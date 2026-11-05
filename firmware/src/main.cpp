#include <Arduino.h>

#include "hal/rtc_ds3231.h"
#include "pins_config.h"

bool rtcReady = false;

void printRtcTime()
{
    char rtcTime[RTC_ISO8601_BUF_SIZE];
    if (rtc_now_iso8601(rtcTime, sizeof(rtcTime)))
    {
        Serial.printf("[RTC] Heure actuelle : %s\n", rtcTime);
    }
    else
    {
        Serial.println("[RTC] Lecture impossible ou heure invalide.");
    }
}

void setup()
{
    Serial.begin(115200);
    delay(1000);

    Serial.println();
    Serial.println("======================================");
    Serial.println("        TEST RTC DS3231 - ESP32");
    Serial.println("======================================");
    Serial.println("[RTC] Initialisation I2C...");

    rtcReady = rtc_init(RTC_SDA_PIN, RTC_SCL_PIN);
    if (!rtcReady)
    {
        Serial.println("[RTC] ERREUR : DS3231 non detecte, verifier SDA/SCL.");
        return;
    }

    Serial.println("[RTC] DS3231 detecte.");
    printRtcTime();
}

void loop()
{
    static uint32_t lastRtcPrint = 0;

    if (rtcReady && millis() - lastRtcPrint >= 5000)
    {
        lastRtcPrint = millis();
        printRtcTime();
    }

    delay(20);
}
