#include <Arduino.h>
#include <LittleFS.h>
#include <string.h>
#include "log_format.h"

namespace
{

constexpr const char *TEST_LOG_FILE_PATH = "/littlefs_test_logs.csv";
uint8_t failures = 0;

void check(const char *name, bool passed)
{
  Serial.printf("[%s] %s\n", passed ? "PASS" : "FAIL", name);
  if (!passed)
    failures++;
}

bool resetTestLog()
{
  LittleFS.remove(TEST_LOG_FILE_PATH);
  LittleFS.remove("/littlefs_test_logs.tmp");
  LittleFS.remove("/littlefs_test_logs.bak");

  File file = LittleFS.open(TEST_LOG_FILE_PATH, "w");
  if (!file)
    return false;
  file.close();
  return true;
}

bool printTestLog()
{
  File file = LittleFS.open(TEST_LOG_FILE_PATH, "r");
  if (!file)
    return false;

  Serial.println("\n--- CSV_LITTLEFS_BEGIN ---");
  while (file.available())
    Serial.write(file.read());
  Serial.println("--- CSV_LITTLEFS_END ---");
  file.close();
  return true;
}

void printLittleFsUsage()
{
  const size_t totalBytes = LittleFS.totalBytes();
  const size_t usedBytes = LittleFS.usedBytes();
  const unsigned int usedPercent =
      totalBytes > 0
          ? static_cast<unsigned int>((static_cast<uint64_t>(usedBytes) * 100) / totalBytes)
          : 0;

  Serial.print("Espace LittleFS utilise : ");
  Serial.print(usedBytes);
  Serial.print(" / ");
  Serial.print(totalBytes);
  Serial.print(" octets (");
  Serial.print(usedPercent);
  Serial.println("%)");
}

void runStorageTests()
{
  Serial.println("\n--- TESTS LITTLEFS / STOCKAGE ---");

  bool initialized = storage_init();
  check("Initialisation et montage LittleFS", initialized);
  if (!initialized)
    return;
  printLittleFsUsage();

  check("Preparation des fichiers de test", resetTestLog());
  if (failures != 0)
    return;

  check("Compteurs initialement a zero",
        storage_count_by_status(LOG_STATUS_PENDING) == 0 &&
            storage_count_by_status(LOG_STATUS_SENT) == 0 &&
            storage_count_by_status(LOG_STATUS_FAILED) == 0);

  uint32_t firstIndex = UINT32_MAX;
  uint32_t secondIndex = UINT32_MAX;
  uint32_t thirdIndex = UINT32_MAX;

  check("Refus d'un horodatage de longueur invalide",
        !storage_append_log("date-invalide", "AG000", "CHECKPOINT_000", nullptr));

  bool appended =
      storage_append_log("2026-11-05T09:00:00Z", "AG001", "CHECKPOINT_001", &firstIndex) &&
      storage_append_log("2026-11-05T09:01:00Z", "AG002", "CHECKPOINT_002", &secondIndex) &&
      storage_append_log("2026-11-05T09:02:00Z", "AG003", "CHECKPOINT_003", &thirdIndex);
  check("Ecriture de trois logs et indexation", appended &&
                                                   firstIndex == 0 &&
                                                   secondIndex == 1 &&
                                                   thirdIndex == 2);

  check("Comptage des logs en attente",
        storage_count_by_status(LOG_STATUS_PENDING) == 3);

  LogEntry pendingEntries[3]{};
  size_t pendingCount =
      storage_find_by_status(LOG_STATUS_PENDING, pendingEntries, 3);
  check("Lecture et decodage des logs",
        pendingCount == 3 &&
            strcmp(pendingEntries[0].timestamp_iso, "2026-11-05T09:00:00Z") == 0 &&
            strcmp(pendingEntries[0].id_agent, "AG001") == 0 &&
            strcmp(pendingEntries[0].id_checkpoint, "CHECKPOINT_001") == 0 &&
            pendingEntries[0].line_index == 0 &&
            pendingEntries[0].id == 0);

  check("Echec MQTT conserve avec le statut erreur",
        storage_handle_send_result(secondIndex, false) &&
            storage_count_by_status(LOG_STATUS_PENDING) == 2 &&
            storage_count_by_status(LOG_STATUS_FAILED) == 1);

  check("Suppression immediate apres ACK MQTT",
        storage_handle_send_result(firstIndex, true) &&
            storage_count_by_status(LOG_STATUS_SENT) == 0 &&
            storage_count_by_status(LOG_STATUS_PENDING) == 1 &&
            storage_count_by_status(LOG_STATUS_FAILED) == 1);

  check("Refus d'une mise a jour hors limites",
        !storage_handle_send_result(99, true));

  char logId[64]{};
  storage_build_log_id(pendingEntries[2], logId, sizeof(logId));
  check("Generation de l'identifiant de log",
        strcmp(logId, "20261105T090200Z-CHECKPOINT_003") == 0);

  check("Detection du seuil d'espace a 0 pour cent",
        storage_is_space_low(0));

  check("Compaction du fichier",
        storage_reclaim_space() &&
            storage_count_by_status(LOG_STATUS_PENDING) == 1 &&
            storage_count_by_status(LOG_STATUS_SENT) == 0 &&
            storage_count_by_status(LOG_STATUS_FAILED) == 1);

  LogEntry remaining[2]{};
  size_t remainingCount =
      storage_find_by_status(LOG_STATUS_PENDING, remaining, 2);
  check("Conservation des logs non envoyes apres compaction",
        remainingCount == 1 &&
            remaining[0].line_index == 1 &&
            strcmp(remaining[0].id_agent, "AG003") == 0 &&
            strcmp(remaining[0].id_checkpoint, "CHECKPOINT_003") == 0);

  uint32_t appendedIndex = UINT32_MAX;
  check("Nouvelle ecriture apres compaction",
        storage_append_log("2026-11-05T09:03:00Z", "AG004", "CHECKPOINT_004",
                           &appendedIndex) &&
            appendedIndex == 2 &&
            storage_count_by_status(LOG_STATUS_PENDING) == 2);

  File file = LittleFS.open(TEST_LOG_FILE_PATH, "r");
  bool fixedLineSize = file && file.size() == 3 * LOG_LINE_LEN;
  if (file)
    file.close();
  check("Taille fixe des lignes CSV", fixedLineSize);

  check("Affichage du CSV lu depuis LittleFS", printTestLog());
  printLittleFsUsage();
  Serial.printf("\nResultat LittleFS : %u echec(s)\n", failures);
}

} // namespace

void setup()
{
  Serial.begin(115200);
  delay(1000);

  Serial.println("\n================================");
  Serial.println(" TEST FONCTIONNEL LITTLEFS");
  Serial.println(" ATTENTION: le formatage efface tous les fichiers LittleFS");
  Serial.println("================================");

  runStorageTests();
}

void loop()
{
  delay(1000);
}
