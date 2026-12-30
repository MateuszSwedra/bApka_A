#pragma once

#include "device_config.h"
#include <ArduinoJson.h>

struct DeviceState {
  bool ok = false;
  int weekday = 0;
  bool shouldAlarm = false;
  /** scheduleId pierwszej dawki z shouldAlarm (do mark TAKEN). */
  String alarmScheduleId;
  /** MEDICATION / BLOOD_PRESSURE / BLOOD_SUGAR / ... */
  String alarmActivityType;
  bool moodPromptActive = false;
  String rawJson;
};

bool wifiConnect(const DeviceConfig &cfg);
bool apiClaim(DeviceConfig &cfg, const String &claimToken, String &errorOut);
bool apiGetState(const DeviceConfig &cfg, DeviceState &state, String &errorOut);
bool apiSos(const DeviceConfig &cfg, const String &note, const String &clientEventId,
            String &errorOut);
bool apiMarkDose(const DeviceConfig &cfg, const String &scheduleId,
                 const char *status, const String &clientEventId,
                 String &errorOut);
bool apiMood(const DeviceConfig &cfg, const char *mood, const String &clientEventId,
             String &errorOut);
bool apiMetric(const DeviceConfig &cfg, const char *type, const char *level,
               const String &scheduleId, const String &clientEventId,
               String &errorOut);
