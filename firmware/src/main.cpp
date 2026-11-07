#include <Arduino.h>

#include "hal/sim_manager.h"
#include "hal/mqtt_manager.h"
#include "hal/rtc_ds3231.h"
#include "hal/softap_manager.h"
#include "log_format.h"
#include "pins_config.h"
#include "system_config.h"

#include <string.h>

// ============================================================
// ETATS DU SYSTEME
// ============================================================

enum class SystemState
{
  START_MODEM,
  INIT_MODEM,
  CONNECT_NETWORK,
  CONNECT_INTERNET,
  INIT_MQTT,
  CONNECT_MQTT,
  RUNNING,
  ERROR_STATE
};

static SystemState systemState = SystemState::START_MODEM;

static uint32_t lastStatusMessage = 0;
static bool testAckPending = false;
static uint32_t testPublishStartedAt = 0;

static void handleSerialPublishTest()
{
  if (!Serial.available())
    return;

  const char command = static_cast<char>(Serial.read());
  if (command != 'p' && command != 'P')
    return;

  if (!mqtt_is_connected())
  {
    Serial.println("[TEST MQTT] Ignore: MQTT n'est pas connecte.");
    return;
  }
  if (testAckPending)
  {
    Serial.println("[TEST MQTT] Un test attend deja son ACK.");
    return;
  }

  char timestamp[RTC_ISO8601_BUF_SIZE];
  if (!rtc_now_iso8601(timestamp, sizeof(timestamp)))
  {
    Serial.println("[TEST MQTT] Heure RTC invalide; aucun log de test cree.");
    return;
  }

  uint32_t lineIndex = 0;
  if (!storage_append_log(timestamp, "TEST1", "MQTTTEST000001", &lineIndex))
  {
    Serial.println("[TEST MQTT] Echec de creation du log dans LittleFS.");
    return;
  }

  LogEntry entry{};
  entry.id = static_cast<int>(lineIndex);
  entry.line_index = lineIndex;
  entry.statut_envoi = LOG_STATUS_PENDING;
  memcpy(entry.timestamp_iso, timestamp, sizeof(entry.timestamp_iso));
  memcpy(entry.id_agent, "TEST1", sizeof("TEST1"));
  memcpy(entry.id_checkpoint, "MQTTTEST000001", sizeof("MQTTTEST000001"));

  Serial.printf("[TEST MQTT] Publication du log de test %u...\n", lineIndex);
  if (!mqtt_publish_log(entry))
  {
    Serial.println("[TEST MQTT] Publication echouee; le log reste conserve en erreur.");
    return;
  }

  testPublishStartedAt = millis();
  testAckPending = true;
  Serial.println("[TEST MQTT] Publication acceptee par le modem; attente de l'ACK backend.");
}

// ============================================================
// INITIALISATION
// ============================================================

void setup()
{
  Serial.begin(115200);

  delay(1000);

  Serial.println();
  Serial.println("======================================");
  Serial.println(" RONDE DE SECURITE - BOITIER PN-01");
  Serial.println(" ESP32 + SIM7600E-H + HIVEMQ CLOUD");
  Serial.println("======================================");

  Serial.print("[INFO] Firmware : ");
  Serial.println(FIRMWARE_VERSION);

  Serial.print("[INFO] Device ID : ");
  Serial.println(DEVICE_ID);

  if (!rtc_init(RTC_SDA_PIN, RTC_SCL_PIN))
  {
    Serial.println("[WARN] RTC DS3231 indisponible; MQTT TLS attendra une heure valide.");
  }
  else if (!rtc_is_valid())
  {
    Serial.println("[WARN] Heure RTC invalide; synchronisez-la depuis le dashboard.");
  }

  if (!storage_init())
    Serial.println("[ERROR] LittleFS indisponible; les logs ne seront pas persistants.");

  softap_set_password_hash(RESCUE_PASS);
  softap_start();
}

// ============================================================
// BOUCLE PRINCIPALE
// ============================================================

void loop()
{
  softap_loop();

  switch (systemState)
  {
    // --------------------------------------------------------
    // 1. DEMARRAGE MODEM
    // --------------------------------------------------------

  case SystemState::START_MODEM:

    if (sim_power_on())
    {
      Serial.println("[PASS] Modem operationnel.");

      systemState = SystemState::INIT_MODEM;
    }

    break;

    // --------------------------------------------------------
    // 2. INITIALISATION TINYGSM
    // --------------------------------------------------------

  case SystemState::INIT_MODEM:

    if (sim_init_modem())
    {
      Serial.println("[PASS] Modem initialise.");

      systemState = SystemState::CONNECT_NETWORK;
    }
    else
    {
      Serial.println("[WARN] Nouvelle tentative initialisation.");

      delay(2000);
    }

    break;

    // --------------------------------------------------------
    // 3. ATTENTE RESEAU MOBILE
    // --------------------------------------------------------

  case SystemState::CONNECT_NETWORK:

    if (sim_wait_network_ready(SIM_NET_TIMEOUT_MS))
    {
      Serial.println("[PASS] Reseau mobile disponible.");

      systemState = SystemState::CONNECT_INTERNET;
    }

    break;

    // --------------------------------------------------------
    // 4. CONNEXION INTERNET
    // --------------------------------------------------------

  case SystemState::CONNECT_INTERNET:

    if (sim_connect_internet())
    {
      Serial.println("[PASS] Connexion Internet 4G.");

      systemState = SystemState::INIT_MQTT;
    }

    break;

    // --------------------------------------------------------
    // 5. INITIALISATION MQTT
    // --------------------------------------------------------

  case SystemState::INIT_MQTT:

    if (mqtt_init())
    {
      Serial.println("[PASS] Gestionnaire MQTT initialise.");
      systemState = SystemState::CONNECT_MQTT;
    }
    else
    {
      Serial.println("[WARN] Nouvelle tentative initialisation MQTT.");
      delay(2000);
    }

    break;

    // --------------------------------------------------------
    // 6. CONNEXION HIVEMQ
    // --------------------------------------------------------

  case SystemState::CONNECT_MQTT:

    mqtt_maintain();
    if (mqtt_is_connected())
    {
      Serial.println("[PASS] Connexion HiveMQ Cloud.");

      systemState = SystemState::RUNNING;
    }

    break;

    // --------------------------------------------------------
    // 7. FONCTIONNEMENT NORMAL
    // --------------------------------------------------------

  case SystemState::RUNNING:

    mqtt_maintain();
    handleSerialPublishTest();

    if (testAckPending)
    {
      if (mqtt_wait_ack(MQTT_ACK_TIMEOUT_MS))
      {
        testAckPending = false;
        Serial.println("[TEST MQTT] ACK recu; log de test supprime de LittleFS.");
      }
      else if (millis() - testPublishStartedAt >= MQTT_ACK_TIMEOUT_MS)
      {
        testAckPending = false;
        Serial.println("[TEST MQTT] Aucun ACK; le log est conserve en erreur dans LittleFS.");
      }
    }

    // Ici, le firmware continue ses tâches :
    // - Lecture RFID
    // - Horodatage DS3231
    // - Enregistrement LittleFS
    // - Synchronisation des logs
    // - Gestion des ACK

    if (millis() - lastStatusMessage >= 10000)
    {
      lastStatusMessage = millis();

      Serial.print("[SYSTEM] MQTT : ");

      Serial.println(
          mqtt_is_connected() ? "CONNECTE" : "DECONNECTE");
    }

    break;

    // --------------------------------------------------------
    // 8. ERREUR
    // --------------------------------------------------------

  case SystemState::ERROR_STATE:

    Serial.println("[ERROR] Erreur systeme.");

    delay(3000);

    break;
  }

  delay(5);
}

