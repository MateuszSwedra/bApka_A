#include "confirm.h"

#include "api_client.h"
#include "device_config.h"
#include "hardware.h"
#include "pins.h"

#include <Arduino.h>
#include <WiFi.h>

static uint32_t confirmLowSinceMs = 0;
static bool confirmArmed = true;
static uint32_t confirmCooldownUntilMs = 0;
static uint32_t confirmEventSeq = 0;

static void confirmFeedbackOk() {
  hardwareAllLedsOn();
  hardwareBeep(160);
  delay(70);
  hardwareBeep(220);
  hardwareAllLedsOff();
}

static void confirmFeedbackFail() {
  hardwareBeep(70);
  delay(50);
  hardwareBeep(70);
  delay(50);
  hardwareBeep(70);
}

void confirmBegin() {
  hardwareConfirmBegin();
  confirmLowSinceMs = 0;
  confirmArmed = true;
  confirmCooldownUntilMs = 0;
}

bool confirmPoll(DeviceConfig &cfg, const String &scheduleId, bool alarmActive) {
  const uint32_t now = millis();
  const bool pressed = hardwareConfirmPressedRaw();

  if (!pressed) {
    confirmLowSinceMs = 0;
    confirmArmed = true;
    return false;
  }

  if (confirmLowSinceMs == 0) {
    confirmLowSinceMs = now;
    return false;
  }
  if ((now - confirmLowSinceMs) < CONFIRM_DEBOUNCE_MS) {
    return false;
  }
  if (!confirmArmed) {
    return false;
  }
  if ((int32_t)(now - confirmCooldownUntilMs) < 0) {
    Serial.println(F("CONFIRM cooldown"));
    confirmArmed = false;
    return false;
  }

  confirmArmed = false;
  confirmCooldownUntilMs = now + CONFIRM_COOLDOWN_MS;
  confirmEventSeq++;

  Serial.printf("CONFIRM press gpio=%d seq=%lu alarm=%d sched=%s\n", CONFIRM_PIN,
                (unsigned long)confirmEventSeq, alarmActive ? 1 : 0,
                scheduleId.c_str());

  if (!alarmActive) {
    Serial.println(F("CONFIRM ignored (no alarm)"));
    return false;
  }
  if (scheduleId.length() == 0) {
    Serial.println(F("CONFIRM no scheduleId"));
    confirmFeedbackFail();
    return false;
  }
  if (!cfg.configured || cfg.deviceSecret.length() == 0) {
    Serial.println(F("CONFIRM not claimed"));
    confirmFeedbackFail();
    return false;
  }
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println(F("CONFIRM no WiFi"));
    confirmFeedbackFail();
    return false;
  }

  char eventId[48];
  snprintf(eventId, sizeof(eventId), "taken-%lu-%lu", (unsigned long)now,
           (unsigned long)confirmEventSeq);

  // Wycisz od razu — tak samo jak skala przy humorze/vitals.
  hardwareBuzzerOff();

  Serial.printf("CONFIRM POST TAKEN %s evt=%s\n", scheduleId.c_str(), eventId);
  String err;
  if (apiMarkDose(cfg, scheduleId, "TAKEN", String(eventId), err)) {
    Serial.println(F("CONFIRM OK"));
    confirmFeedbackOk();
    return true;
  }

  Serial.print(F("CONFIRM FAIL: "));
  Serial.println(err);
  confirmFeedbackFail();
  return false;
}
