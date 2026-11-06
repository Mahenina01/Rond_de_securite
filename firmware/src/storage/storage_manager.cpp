#include "../include/log_format.h"
#include <Arduino.h>
#include <string.h>

namespace
{

#ifdef LITTLEFS_TEST_MODE
  const char *LOG_FILE_PATH = "/littlefs_test_logs.csv";
  const char *LOG_TMP_PATH = "/littlefs_test_logs.tmp";
  const char *LOG_BACKUP_PATH = "/littlefs_test_logs.bak";
#else
  const char *LOG_FILE_PATH = "/logs.csv";
  const char *LOG_TMP_PATH = "/logs.tmp";
  const char *LOG_BACKUP_PATH = "/logs.bak";
#endif

  // Nombre de lignes traitées entre chaque yield() pendant la compaction.
  const uint32_t RECLAIM_YIELD_EVERY_N_LINES = 50;

  void padRight(char *dst, const char *src, size_t width, char padChar)
  {
    size_t len = strlen(src);
    size_t copyLen = (len < width) ? len : width;
    memcpy(dst, src, copyLen);
    for (size_t i = copyLen; i < width; ++i)
      dst[i] = padChar;
  }

  void padLeft(char *dst, const char *src, size_t width, char padChar)
  {
    size_t len = strlen(src);
    size_t copyLen = (len < width) ? len : width;
    size_t offset = width - copyLen;
    for (size_t i = 0; i < offset; ++i)
      dst[i] = padChar;
    memcpy(dst + offset, src + (len - copyLen), copyLen);
  }

  void compactTimestamp(const char *iso, char *out, size_t outLen)
  {
    size_t j = 0;
    for (size_t i = 0; iso[i] != '\0' && j + 1 < outLen; ++i)
    {
      if (iso[i] != '-' && iso[i] != ':')
        out[j++] = iso[i];
    }
    out[j] = '\0';
  }

  bool compactLogs(bool removeSent, bool removeLine, uint32_t lineToRemove)
  {
    File src = LittleFS.open(LOG_FILE_PATH, "r");
    if (!src)
      return false;

    const size_t sourceSize = src.size();
    if (sourceSize % LOG_LINE_LEN != 0)
    {
      Serial.println("[storage] Fichier de logs incomplet; compaction annulee");
      src.close();
      return false;
    }
    if (removeLine && lineToRemove >= sourceSize / LOG_LINE_LEN)
    {
      src.close();
      return false;
    }

    File tmp = LittleFS.open(LOG_TMP_PATH, "w");
    if (!tmp)
    {
      src.close();
      return false;
    }

    uint8_t buffer[LOG_LINE_LEN];
    uint32_t lineIndex = 0;
    uint32_t removedLines = 0;
    bool ioOk = true;
    const size_t statusOffset = LOG_FIELD_TIMESTAMP_LEN + 1 + LOG_FIELD_AGENT_LEN + 1 +
                                LOG_FIELD_CHECKPOINT_LEN + 1;

    while (src.available())
    {
      if (src.read(buffer, LOG_LINE_LEN) != LOG_LINE_LEN)
      {
        ioOk = false;
        break;
      }

      const bool removeCurrentLine =
          (removeLine && lineIndex == lineToRemove) ||
          (removeSent && buffer[statusOffset] == LOG_STATUS_SENT);
      if (removeCurrentLine)
      {
        removedLines++;
      }
      else if (tmp.write(buffer, LOG_LINE_LEN) != LOG_LINE_LEN)
      {
        ioOk = false;
        break;
      }

      if (++lineIndex % RECLAIM_YIELD_EVERY_N_LINES == 0)
        yield();
    }

    src.close();
    tmp.close();

    if (!ioOk)
    {
      LittleFS.remove(LOG_TMP_PATH);
      Serial.println("[storage] Echec lecture/ecriture pendant la compaction");
      return false;
    }

    if (removedLines == 0)
    {
      LittleFS.remove(LOG_TMP_PATH);
      return !removeLine;
    }

    File verifiedTmp = LittleFS.open(LOG_TMP_PATH, "r");
    const size_t expectedSize = sourceSize - (removedLines * LOG_LINE_LEN);
    const bool tempIsComplete = verifiedTmp && verifiedTmp.size() == expectedSize;
    if (verifiedTmp)
      verifiedTmp.close();
    if (!tempIsComplete)
    {
      LittleFS.remove(LOG_TMP_PATH);
      Serial.println("[storage] Fichier temporaire incomplet; logs originaux conserves");
      return false;
    }

    if (LittleFS.exists(LOG_BACKUP_PATH) && !LittleFS.remove(LOG_BACKUP_PATH))
    {
      LittleFS.remove(LOG_TMP_PATH);
      Serial.println("[storage] Impossible de nettoyer l'ancien fichier de sauvegarde");
      return false;
    }

    if (!LittleFS.rename(LOG_FILE_PATH, LOG_BACKUP_PATH))
    {
      LittleFS.remove(LOG_TMP_PATH);
      Serial.println("[storage] Impossible de sauvegarder les logs avant compaction");
      return false;
    }

    if (!LittleFS.rename(LOG_TMP_PATH, LOG_FILE_PATH))
    {
      const bool restored = LittleFS.rename(LOG_BACKUP_PATH, LOG_FILE_PATH);
      Serial.println(restored
                         ? "[storage] Compaction annulee; logs originaux restaures"
                         : "[storage] Echec compaction; logs recuperables dans logs.bak");
      return false;
    }

    if (LittleFS.exists(LOG_BACKUP_PATH) && !LittleFS.remove(LOG_BACKUP_PATH))
      Serial.println("[storage] Avertissement: logs.bak sera nettoye au prochain montage");

    Serial.printf("[storage] Compaction terminee (%u lignes supprimees)\n", removedLines);
    return true;
  }

  bool writeLogStatus(uint32_t lineIndex, LogStatus status)
  {
    File file = LittleFS.open(LOG_FILE_PATH, "r+");
    if (!file)
      return false;
    if (file.size() % LOG_LINE_LEN != 0 || lineIndex >= file.size() / LOG_LINE_LEN)
    {
      file.close();
      return false;
    }

    const uint32_t statusOffset =
        LOG_FIELD_TIMESTAMP_LEN + 1 + LOG_FIELD_AGENT_LEN + 1 + LOG_FIELD_CHECKPOINT_LEN + 1;
    const uint32_t byteOffset = lineIndex * LOG_LINE_LEN + statusOffset;

    if (byteOffset >= file.size() || !file.seek(byteOffset))
    {
      file.close();
      return false;
    }

    const size_t bytesWritten = file.write(static_cast<uint8_t>(status));
    file.close();
    return bytesWritten == 1;
  }

} // namespace

bool storage_init()
{
#ifdef LITTLEFS_TEST_MODE
  constexpr bool formatOnMountFailure = true;
  Serial.println("[storage] TEST: formatage autorise si le montage echoue; "
                 "tous les fichiers LittleFS seront effaces.");
#else
  constexpr bool formatOnMountFailure = false;
#endif

  if (!LittleFS.begin(formatOnMountFailure, "/littlefs", 10, "littlefs"))
  {
    Serial.println("[storage] Echec montage LittleFS");
    return false;
  }

  if (!LittleFS.exists(LOG_FILE_PATH) && LittleFS.exists(LOG_BACKUP_PATH))
  {
    if (!LittleFS.rename(LOG_BACKUP_PATH, LOG_FILE_PATH))
    {
      Serial.println("[storage] Echec restauration de logs.bak");
      return false;
    }
  }
  else if (LittleFS.exists(LOG_BACKUP_PATH) && !LittleFS.remove(LOG_BACKUP_PATH))
  {
    Serial.println("[storage] Echec nettoyage de logs.bak");
    return false;
  }

  if (LittleFS.exists(LOG_TMP_PATH) && !LittleFS.remove(LOG_TMP_PATH))
  {
    Serial.println("[storage] Echec nettoyage du fichier temporaire");
    return false;
  }

  if (!LittleFS.exists(LOG_FILE_PATH))
  {
    File f = LittleFS.open(LOG_FILE_PATH, "w");
    if (!f)
      return false;
    f.close();
  }

  if (storage_count_by_status(LOG_STATUS_SENT) > 0 && !storage_reclaim_space())
  {
    Serial.println("[storage] Logs acquittes conserves temporairement; nettoyage a reessayer");
  }

  return true;
}

bool storage_append_log(const char *timestamp_iso, const char *id_agent,
                        const char *id_checkpoint, uint32_t *out_line_index)
{
  if (strlen(timestamp_iso) != LOG_FIELD_TIMESTAMP_LEN)
    return false;

  // Espace insuffisant : tente une compaction avant d'écrire.
  if (storage_is_space_low())
  {
    storage_reclaim_space();
  }

  File f = LittleFS.open(LOG_FILE_PATH, "a");
  if (!f)
    return false;

  uint32_t lineIndex = f.size() / LOG_LINE_LEN;

  char line[LOG_LINE_LEN + 1];
  char agentField[LOG_FIELD_AGENT_LEN + 1];
  char checkpointField[LOG_FIELD_CHECKPOINT_LEN + 1];
  padRight(agentField, id_agent, LOG_FIELD_AGENT_LEN, ' ');
  padLeft(checkpointField, id_checkpoint, LOG_FIELD_CHECKPOINT_LEN, '0');

  int written = snprintf(line, sizeof(line), "%.*s,%.*s,%.*s,%c\n",
                         LOG_FIELD_TIMESTAMP_LEN, timestamp_iso,
                         LOG_FIELD_AGENT_LEN, agentField,
                         LOG_FIELD_CHECKPOINT_LEN, checkpointField,
                         (char)LOG_STATUS_PENDING);
  if (written != LOG_LINE_LEN)
  {
    f.close();
    return false;
  }

  size_t bytesWritten = f.write((const uint8_t *)line, LOG_LINE_LEN);
  f.close();
  if (bytesWritten != LOG_LINE_LEN)
    return false;

  if (out_line_index != nullptr)
    *out_line_index = lineIndex;
  return true;
}

bool storage_update_status(uint32_t line_index, LogStatus new_status)
{
  if (new_status == LOG_STATUS_SENT)
    return storage_handle_send_result(line_index, true);

  if (new_status != LOG_STATUS_PENDING && new_status != LOG_STATUS_FAILED)
    return false;

  return writeLogStatus(line_index, new_status);
}

bool storage_handle_send_result(uint32_t line_index, bool acknowledged)
{
  if (acknowledged)
  {
    if (!writeLogStatus(line_index, LOG_STATUS_SENT))
      return false;
    return compactLogs(true, false, 0);
  }

  return storage_update_status(line_index, LOG_STATUS_FAILED);
}

size_t storage_find_by_status(LogStatus status, LogEntry *out_entries, size_t max_entries)
{
  if (out_entries == nullptr || max_entries == 0)
    return 0;

  File f = LittleFS.open(LOG_FILE_PATH, "r");
  if (!f)
    return 0;

  size_t found = 0;
  uint32_t lineIndex = 0;
  uint8_t buffer[LOG_LINE_LEN];

  while (found < max_entries && f.available() >= LOG_LINE_LEN)
  {
    if (f.read(buffer, LOG_LINE_LEN) != LOG_LINE_LEN)
      break;

    LogEntry entry{};
    memcpy(entry.timestamp_iso, buffer, LOG_FIELD_TIMESTAMP_LEN);
    entry.timestamp_iso[LOG_FIELD_TIMESTAMP_LEN] = '\0';

    size_t agentOffset = LOG_FIELD_TIMESTAMP_LEN + 1;
    memcpy(entry.id_agent, buffer + agentOffset, LOG_FIELD_AGENT_LEN);
    entry.id_agent[LOG_FIELD_AGENT_LEN] = '\0';

    size_t checkpointOffset = agentOffset + LOG_FIELD_AGENT_LEN + 1;
    memcpy(entry.id_checkpoint, buffer + checkpointOffset, LOG_FIELD_CHECKPOINT_LEN);
    entry.id_checkpoint[LOG_FIELD_CHECKPOINT_LEN] = '\0';

    size_t statusOffset = checkpointOffset + LOG_FIELD_CHECKPOINT_LEN + 1;
    entry.statut_envoi = (LogStatus)buffer[statusOffset];
    
    // Assignation des deux identifiants
    entry.line_index = lineIndex;
    entry.id = lineIndex; // L'identifiant unique correspond au numéro de ligne

    if (entry.statut_envoi == status)
      out_entries[found++] = entry;
    lineIndex++;
  }

  f.close();
  return found;
}

 size_t storage_count_by_status(LogStatus status)
{
  File f = LittleFS.open(LOG_FILE_PATH, "r");
  if (!f)
    return 0;

  size_t count = 0;
  uint8_t buffer[LOG_LINE_LEN];

  const size_t statusOffset = LOG_FIELD_TIMESTAMP_LEN + 1 + LOG_FIELD_AGENT_LEN + 1 +
                              LOG_FIELD_CHECKPOINT_LEN + 1;

  while (f.available() >= LOG_LINE_LEN)
  {
    if (f.read(buffer, LOG_LINE_LEN) != LOG_LINE_LEN)
      break;

    LogStatus lineStatus = (LogStatus)buffer[statusOffset];
    if (lineStatus == status)
    {
      count++;
    }
  }

  f.close();
  return count;
}

void storage_build_log_id(const LogEntry &entry, char *out, size_t out_len)
{
  char compact[LOG_FIELD_TIMESTAMP_LEN + 1];
  compactTimestamp(entry.timestamp_iso, compact, sizeof(compact));
  snprintf(out, out_len, "%s-%s", compact, entry.id_checkpoint);
}

bool storage_is_space_low(uint8_t threshold_percent)
{
  size_t total = LittleFS.totalBytes();
  size_t used = LittleFS.usedBytes();
  if (total == 0)
    return true;

  uint8_t usedPercent = (uint8_t)((used * 100UL) / total);
  return usedPercent >= threshold_percent;
}

bool storage_reclaim_space()
{
  return compactLogs(true, false, 0);
}