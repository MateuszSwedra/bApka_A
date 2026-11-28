#pragma once

#include "device_config.h"
#include <Arduino.h>

void confirmBegin();

/**
 * Poll przycisku potwierdzenia dawki (GPIO CONFIRM_PIN).
 * Gdy alarm aktywny i jest scheduleId — POST mark TAKEN.
 * @return true jeśli dawka została oznaczona (caller wycisza alarm)
 */
bool confirmPoll(DeviceConfig &cfg, const String &scheduleId, bool alarmActive);
