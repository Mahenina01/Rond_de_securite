#include "hal/mqtt_manager.h"
#include "hal/sim_manager.h"
#include "system_config.h"

#include <Arduino.h>
#include <ArduinoJson.h>
#include <stdio.h>
#include <string.h>

namespace
{

constexpr size_t AT_LINE_BUFFER_SIZE = MQTT_BUFFER_SIZE + 1;
constexpr uint32_t AT_COMMAND_TIMEOUT_MS = 5000;
constexpr uint32_t MQTT_SERVICE_TIMEOUT_MS = 15000;
constexpr uint32_t MQTT_PUBLISH_TIMEOUT_MS = 30000;
constexpr uint32_t MQTT_DISCONNECT_TIMEOUT_MS = 5000;

char topicData[64];
char topicAck[64];
char mqttClientId[32];

char atLine[AT_LINE_BUFFER_SIZE];
size_t atLineLength = 0;
bool atLineOverflow = false;
bool promptReceived = false;
bool commandOk = false;
bool commandError = false;
char commandErrorLine[96];

bool mqttInitialized = false;
bool mqttServiceStarted = false;
bool mqttClientAcquired = false;
bool mqttConnected = false;
bool startResultReceived = false;
bool startResultOk = false;
int startResultCode = -1;
bool connectResultReceived = false;
bool connectResultOk = false;
bool subscribeResultReceived = false;
bool subscribeResultOk = false;
bool publishResultReceived = false;
bool publishResultOk = false;

enum class IncomingField
{
    NONE,
    TOPIC,
    PAYLOAD
};

IncomingField incomingField = IncomingField::NONE;
size_t expectedTopicLength = 0;
size_t expectedPayloadLength = 0;
char incomingTopic[128];
char incomingPayload[MQTT_BUFFER_SIZE + 1];
bool incomingMessageReady = false;

volatile bool ackReceived = false;
volatile uint32_t ackTargetId = 0;
uint32_t ackLineIndex = 0;
bool ackWaiting = false;
uint32_t ackStartMs = 0;

uint32_t nextReconnectAt = 0;
uint32_t reconnectDelayMs = MQTT_RECONNECT_INITIAL_MS;

void processIncomingMessage()
{
    if (strcmp(incomingTopic, topicAck) != 0)
        return;

    JsonDocument ackDoc;
    DeserializationError error =
        deserializeJson(ackDoc, incomingPayload, expectedPayloadLength);
    if (error || !ackDoc["id"].is<uint32_t>())
    {
        Serial.println("[MQTT] ACK invalide ou JSON mal forme");
        return;
    }

    if (ackDoc["id"].as<uint32_t>() == ackTargetId)
        ackReceived = true;
}

void handleAtLine(const char *line)
{
    if (incomingField != IncomingField::NONE)
    {
        const size_t actualLength = strlen(line);
        if (incomingField == IncomingField::TOPIC)
        {
            if (actualLength == expectedTopicLength &&
                actualLength < sizeof(incomingTopic))
            {
                memcpy(incomingTopic, line, actualLength + 1);
            }
            else
            {
                incomingTopic[0] = '\0';
                Serial.println("[MQTT] Longueur de sujet recu invalide");
            }
        }
        else
        {
            if (actualLength == expectedPayloadLength &&
                actualLength < sizeof(incomingPayload))
            {
                memcpy(incomingPayload, line, actualLength);
                incomingPayload[actualLength] = '\0';
                incomingMessageReady = true;
            }
            else
            {
                incomingMessageReady = false;
                Serial.println("[MQTT] Longueur de payload recu invalide");
            }
        }
        incomingField = IncomingField::NONE;
        return;
    }

    if (strcmp(line, "OK") == 0)
    {
        commandOk = true;
        return;
    }
    if (strcmp(line, "ERROR") == 0 || strncmp(line, "+CME ERROR:", 11) == 0)
    {
        commandError = true;
        snprintf(commandErrorLine, sizeof(commandErrorLine), "%s", line);
        Serial.printf("[SIM AT] Reponse modem: %s\n", commandErrorLine);
        return;
    }

    int clientIndex = -1;
    int result = -1;
    if (sscanf(line, "+CMQTTSTART: %d", &result) == 1)
    {
        startResultReceived = true;
        startResultCode = result;
        startResultOk = (result == 0);
        mqttServiceStarted = startResultOk;
        Serial.printf("[SIM AT] +CMQTTSTART: %d\n", result);
        return;
    }
    if (sscanf(line, "+CMQTTCONNECT: %d,%d", &clientIndex, &result) == 2 &&
        clientIndex == MQTT_CLIENT_INDEX)
    {
        connectResultReceived = true;
        connectResultOk = (result == 0);
        mqttConnected = connectResultOk;
        return;
    }
    if (sscanf(line, "+CMQTTSUB: %d,%d", &clientIndex, &result) == 2 &&
        clientIndex == MQTT_CLIENT_INDEX)
    {
        subscribeResultReceived = true;
        subscribeResultOk = (result == 0);
        return;
    }
    if (sscanf(line, "+CMQTTPUB: %d,%d", &clientIndex, &result) == 2 &&
        clientIndex == MQTT_CLIENT_INDEX)
    {
        publishResultReceived = true;
        publishResultOk = (result == 0);
        return;
    }
    if (strncmp(line, "+CMQTTCONNLOST:", 15) == 0)
    {
        mqttConnected = false;
        Serial.println("[MQTT] Le modem signale une perte de connexion");
        return;
    }
    if (strncmp(line, "+CMQTTDISC:", 11) == 0)
    {
        mqttConnected = false;
        return;
    }
    if (strncmp(line, "+CMQTTRXSTART:", 13) == 0)
    {
        int topicLength = 0;
        int payloadLength = 0;
        if (sscanf(line, "+CMQTTRXSTART: %d,%d,%d",
                   &clientIndex, &topicLength, &payloadLength) == 3 &&
            clientIndex == MQTT_CLIENT_INDEX &&
            topicLength >= 0 && topicLength < static_cast<int>(sizeof(incomingTopic)) &&
            payloadLength >= 0 &&
            payloadLength < static_cast<int>(sizeof(incomingPayload)))
        {
            expectedTopicLength = static_cast<size_t>(topicLength);
            expectedPayloadLength = static_cast<size_t>(payloadLength);
            incomingTopic[0] = '\0';
            incomingPayload[0] = '\0';
            incomingMessageReady = false;
        }
        else
        {
            expectedTopicLength = 0;
            expectedPayloadLength = 0;
            incomingMessageReady = false;
            Serial.println("[MQTT] Entete de message recu invalide ou trop grand");
        }
        return;
    }
    if (strncmp(line, "+CMQTTRXTOPIC:", 14) == 0)
    {
        incomingField = IncomingField::TOPIC;
        return;
    }
    if (strncmp(line, "+CMQTTRXPAYLOAD:", 16) == 0)
    {
        incomingField = IncomingField::PAYLOAD;
        return;
    }
    if (strncmp(line, "+CMQTTRXEND:", 12) == 0)
    {
        if (incomingMessageReady)
            processIncomingMessage();
        incomingMessageReady = false;
    }
}

void processModemInput()
{
    HardwareSerial &serial = sim_get_serial();
    while (serial.available() > 0)
    {
        const char value = static_cast<char>(serial.read());
        if (value == '>' && atLineLength == 0)
        {
            promptReceived = true;
            continue;
        }
        if (value == '\r')
            continue;
        if (value == '\n')
        {
            if (!atLineOverflow && atLineLength > 0)
            {
                atLine[atLineLength] = '\0';
                handleAtLine(atLine);
            }
            atLineLength = 0;
            atLineOverflow = false;
            continue;
        }

        if (atLineLength + 1 < sizeof(atLine))
            atLine[atLineLength++] = value;
        else
            atLineOverflow = true;
    }
}

bool waitForCommandResult(uint32_t timeoutMs)
{
    const uint32_t start = millis();
    while (millis() - start < timeoutMs)
    {
        processModemInput();
        if (commandError)
            return false;
        if (commandOk)
            return true;
        delay(1);
    }
    return false;
}

bool sendAtCommand(const char *command, uint32_t timeoutMs = AT_COMMAND_TIMEOUT_MS,
                   const char *commandName = "commande AT")
{
    HardwareSerial &serial = sim_get_serial();
    commandOk = false;
    commandError = false;
    commandErrorLine[0] = '\0';
    serial.print(command);
    serial.print("\r\n");
    if (!waitForCommandResult(timeoutMs))
    {
        if (commandError)
            Serial.printf("[MQTT] %s rejetee par le modem (%s)\n",
                          commandName, commandErrorLine);
        else
            Serial.printf("[MQTT] Aucune reponse OK a %s apres %lu ms\n",
                          commandName, static_cast<unsigned long>(timeoutMs));
        return false;
    }
    return true;
}

bool waitForPrompt(uint32_t timeoutMs)
{
    const uint32_t start = millis();
    while (millis() - start < timeoutMs)
    {
        processModemInput();
        if (promptReceived)
        {
            promptReceived = false;
            return true;
        }
        if (commandError)
            return false;
        delay(1);
    }
    return false;
}

bool sendSizedData(const char *command, const uint8_t *data, size_t length)
{
    HardwareSerial &serial = sim_get_serial();
    promptReceived = false;
    commandOk = false;
    commandError = false;

    serial.print(command);
    serial.print("\r\n");
    if (!waitForPrompt(AT_COMMAND_TIMEOUT_MS))
    {
        Serial.println("[MQTT] Le modem n'a pas demande le contenu AT attendu");
        return false;
    }

    commandOk = false;
    commandError = false;
    if (serial.write(data, length) != length)
    {
        Serial.println("[MQTT] Ecriture incomplete vers le modem");
        return false;
    }
    return waitForCommandResult(AT_COMMAND_TIMEOUT_MS);
}

bool waitForResult(bool &received, bool &succeeded, uint32_t timeoutMs)
{
    const uint32_t start = millis();
    while (millis() - start < timeoutMs)
    {
        processModemInput();
        if (received)
            return succeeded;
        delay(1);
    }
    return false;
}

bool configureTlsProfile()
{
    char command[128];
    snprintf(command, sizeof(command), "AT+CSSLCFG=\"sslversion\",%u,%u",
             MQTT_SSL_CONTEXT, MQTT_TLS_VERSION);
    if (!sendAtCommand(command))
        return false;

    snprintf(command, sizeof(command), "AT+CSSLCFG=\"authmode\",%u,%u",
             MQTT_SSL_CONTEXT, MQTT_TLS_AUTH_MODE);
    if (!sendAtCommand(command))
        return false;

    snprintf(command, sizeof(command), "AT+CSSLCFG=\"enableSNI\",%u,1",
             MQTT_SSL_CONTEXT);
    if (!sendAtCommand(command))
        return false;

    snprintf(command, sizeof(command), "AT+CSSLCFG=\"cacert\",%u,\"%s\"",
             MQTT_SSL_CONTEXT, MQTT_TLS_CA_FILE);
    return sendAtCommand(command);
}

void stopMqttService()
{
    if (mqttConnected)
        sendAtCommand("AT+CMQTTDISC=0,60", MQTT_DISCONNECT_TIMEOUT_MS);
    mqttConnected = false;

    if (mqttClientAcquired)
        sendAtCommand("AT+CMQTTREL=0", AT_COMMAND_TIMEOUT_MS);
    mqttClientAcquired = false;

    if (mqttServiceStarted)
        sendAtCommand("AT+CMQTTSTOP", MQTT_SERVICE_TIMEOUT_MS);
    mqttServiceStarted = false;
}

bool startMqttService()
{
    startResultReceived = false;
    startResultOk = false;
    startResultCode = -1;
    if (!sendAtCommand("AT+CMQTTSTART", MQTT_SERVICE_TIMEOUT_MS, "AT+CMQTTSTART"))
        return false;
    if (!waitForResult(startResultReceived, startResultOk, MQTT_SERVICE_TIMEOUT_MS))
    {
        if (startResultReceived)
            Serial.printf("[MQTT] Le SIM7600 refuse le demarrage MQTT (code %d)\n",
                          startResultCode);
        else
            Serial.println("[MQTT] Delai depasse en attendant l'URC +CMQTTSTART");
        return false;
    }
    return true;
}

bool acquireMqttClient()
{
    char command[96];
    snprintf(command, sizeof(command), "AT+CMQTTACCQ=%u,\"%s\",1",
             MQTT_CLIENT_INDEX, mqttClientId);
    if (!sendAtCommand(command))
        return false;
    mqttClientAcquired = true;

    snprintf(command, sizeof(command), "AT+CMQTTCFG=\"version\",%u,%u",
             MQTT_CLIENT_INDEX, MQTT_PROTOCOL_VERSION);
    if (!sendAtCommand(command))
        return false;

    snprintf(command, sizeof(command), "AT+CMQTTSSLCFG=%u,%u",
             MQTT_CLIENT_INDEX, MQTT_SSL_CONTEXT);
    return sendAtCommand(command);
}

bool connectMqttBroker()
{
    char command[256];
    snprintf(command, sizeof(command),
             "AT+CMQTTCONNECT=%u,\"tcp://%s:%u\",%u,1,\"%s\",\"%s\"",
             MQTT_CLIENT_INDEX, MQTT_BROKER_HOST, MQTT_BROKER_PORT,
             MQTT_KEEPALIVE_S, MQTT_USER, MQTT_PASS);

    connectResultReceived = false;
    connectResultOk = false;
    if (!sendAtCommand(command, MQTT_CONNECT_TIMEOUT_MS))
        return false;
    return waitForResult(connectResultReceived, connectResultOk,
                         MQTT_CONNECT_TIMEOUT_MS);
}

bool subscribeToAckTopic()
{
    char command[96];
    snprintf(command, sizeof(command), "AT+CMQTTSUB=%u,%u,%u",
             MQTT_CLIENT_INDEX, static_cast<unsigned int>(strlen(topicAck)), MQTT_QOS);

    subscribeResultReceived = false;
    subscribeResultOk = false;
    if (!sendSizedData(command, reinterpret_cast<const uint8_t *>(topicAck),
                       strlen(topicAck)))
        return false;
    return waitForResult(subscribeResultReceived, subscribeResultOk,
                         MQTT_CONNECT_TIMEOUT_MS);
}

void initializeTopics()
{
    snprintf(topicData, sizeof(topicData), MQTT_TOPIC_DATA_FMT, DEVICE_ID);
    snprintf(topicAck, sizeof(topicAck), MQTT_TOPIC_ACK_FMT, DEVICE_ID);
    snprintf(mqttClientId, sizeof(mqttClientId), "%s", MQTT_CLIENT_ID);
}

} // namespace

bool mqtt_init()
{
    initializeTopics();
    mqttInitialized = sendAtCommand("ATE0");
    if (mqttInitialized)
        Serial.println("[MQTT] MQTT AT natif du SIM7600 initialise");
    return mqttInitialized;
}

bool mqtt_connect()
{
    if (mqttConnected)
        return true;
    if (!mqttInitialized)
        mqtt_init();
    if (!mqttInitialized)
        return false;

    if (!sim_is_internet_connected())
    {
        Serial.println("[MQTT] Retablissement de la connexion de donnees SIM");
        if (!sim_connect_internet())
            return false;
    }

    if (!configureTlsProfile())
    {
        Serial.println("[MQTT] Echec configuration TLS du modem/CA provisionnee");
        return false;
    }

    if (!mqttServiceStarted && !startMqttService())
    {
        Serial.println("[MQTT] Demarrage du service MQTT AT echoue");
        return false;
    }

    if (!mqttClientAcquired && !acquireMqttClient())
    {
        Serial.println("[MQTT] Acquisition du client MQTT AT echouee");
        stopMqttService();
        return false;
    }

    if (!connectMqttBroker())
    {
        Serial.println("[MQTT] Connexion TLS/MQTT au broker echouee");
        stopMqttService();
        return false;
    }

    if (!subscribeToAckTopic())
    {
        Serial.println("[MQTT] Abonnement au sujet ACK echoue");
        stopMqttService();
        return false;
    }

    Serial.printf("[MQTT] Connecte au broker cellulaire; ACK sur %s\n", topicAck);
    return true;
}

bool mqtt_publish_log(const LogEntry &entry)
{
    if (ackWaiting)
        return false;
    if (!mqttConnected)
    {
        if (!storage_handle_send_result(entry.line_index, false))
            Serial.println("[MQTT] Impossible de marquer le log en erreur dans LittleFS");
        return false;
    }

    JsonDocument doc;
    doc["id"] = entry.id;
    doc["device_id"] = DEVICE_ID;
    doc["timestamp"] = entry.timestamp_iso;
    doc["id_agent"] = entry.id_agent;
    doc["id_checkpoint"] = entry.id_checkpoint;

    char payload[MQTT_BUFFER_SIZE];
    const size_t payloadLength = serializeJson(doc, payload, sizeof(payload));
    if (payloadLength == 0 || payloadLength >= sizeof(payload))
    {
        Serial.println("[MQTT] Echec de serialisation du log");
        storage_handle_send_result(entry.line_index, false);
        return false;
    }

    char command[96];
    snprintf(command, sizeof(command), "AT+CMQTTTOPIC=%u,%u",
             MQTT_CLIENT_INDEX, static_cast<unsigned int>(strlen(topicData)));
    if (!sendSizedData(command, reinterpret_cast<const uint8_t *>(topicData),
                       strlen(topicData)))
    {
        storage_handle_send_result(entry.line_index, false);
        return false;
    }

    snprintf(command, sizeof(command), "AT+CMQTTPAYLOAD=%u,%u",
             MQTT_CLIENT_INDEX, static_cast<unsigned int>(payloadLength));
    if (!sendSizedData(command, reinterpret_cast<const uint8_t *>(payload),
                       payloadLength))
    {
        storage_handle_send_result(entry.line_index, false);
        return false;
    }

    ackReceived = false;
    ackTargetId = static_cast<uint32_t>(entry.id);
    ackLineIndex = entry.line_index;
    publishResultReceived = false;
    publishResultOk = false;
    snprintf(command, sizeof(command), "AT+CMQTTPUB=%u,%u,%u,0",
             MQTT_CLIENT_INDEX, MQTT_QOS, MQTT_PUBLISH_TIMEOUT_MS / 1000);
    if (!sendAtCommand(command, MQTT_PUBLISH_TIMEOUT_MS) ||
        !waitForResult(publishResultReceived, publishResultOk,
                       MQTT_PUBLISH_TIMEOUT_MS))
    {
        storage_handle_send_result(entry.line_index, false);
        Serial.println("[MQTT] Publication via MQTT AT echouee");
        return false;
    }

    ackStartMs = millis();
    ackWaiting = true;
    Serial.printf("[MQTT] Publication demandee sur %s (id=%u)\n",
                  topicData, static_cast<unsigned int>(entry.id));
    return true;
}

void mqtt_loop()
{
    processModemInput();
}

bool mqtt_wait_ack(uint32_t timeout_ms)
{
    if (!ackWaiting)
        return false;

    mqtt_loop();
    if (ackReceived)
    {
        const uint32_t acknowledgedLine = ackLineIndex;
        ackReceived = false;
        ackWaiting = false;
        if (!storage_handle_send_result(acknowledgedLine, true))
        {
            Serial.printf("[MQTT] ACK recu, suppression du log %u impossible\n",
                          acknowledgedLine);
        }
        return true;
    }

    if (millis() - ackStartMs >= timeout_ms)
    {
        ackWaiting = false;
        if (!storage_handle_send_result(ackLineIndex, false))
            Serial.println("[MQTT] Impossible de marquer le log en erreur");
        Serial.println("[MQTT] Delai d'attente ACK depasse");
    }
    return false;
}

bool mqtt_is_connected()
{
    return mqttConnected;
}

void mqtt_maintain()
{
    mqtt_loop();
    if (mqttConnected)
    {
        reconnectDelayMs = MQTT_RECONNECT_INITIAL_MS;
        nextReconnectAt = 0;
        return;
    }

    if (nextReconnectAt != 0 &&
        static_cast<int32_t>(millis() - nextReconnectAt) < 0)
        return;

    if (mqttServiceStarted || mqttClientAcquired)
        stopMqttService();

    if (mqtt_connect())
    {
        reconnectDelayMs = MQTT_RECONNECT_INITIAL_MS;
        nextReconnectAt = 0;
        return;
    }

    nextReconnectAt = millis() + reconnectDelayMs;
    reconnectDelayMs = (reconnectDelayMs >= MQTT_RECONNECT_MAX_MS / 2)
                           ? MQTT_RECONNECT_MAX_MS
                           : reconnectDelayMs * 2;
}

void mqtt_disconnect()
{
    stopMqttService();

    if (ackWaiting)
    {
        ackWaiting = false;
        ackReceived = false;
        if (!storage_handle_send_result(ackLineIndex, false))
            Serial.println("[MQTT] Impossible de marquer le log en erreur");
    }
}
