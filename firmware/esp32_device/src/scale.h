#pragma once

#include "device_config.h"
#include <Arduino.h>

void scaleBegin();

/**
 * Poll 3 przycisków skali (GPIO 16/17/18).
 * - moodPromptActive → POST mood (sad/neutral/happy)
 * - alarm BLOOD_* → POST metric + mark TAKEN
 * @return true jeśli akcja OK (caller może wyciszyć alarm)
 */
bool scalePoll(DeviceConfig &cfg, bool alarmActive, bool moodPromptActive,
               const String &scheduleId, const String &activityType);
