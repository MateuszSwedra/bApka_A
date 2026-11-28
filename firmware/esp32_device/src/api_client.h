#pragma once

#include "device_config.h"
#include <ArduinoJson.h>

struct DeviceState {
  bool ok = false;
  int weekday = 0;
  bool shouldAlarm = false;
  /** scheduleId pierwszej dawki z shouldAlarm (do mark TAKEN). */
  String alarmScheduleId;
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
