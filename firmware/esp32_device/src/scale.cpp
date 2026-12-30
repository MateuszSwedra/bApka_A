#include "scale.h"

#include "api_client.h"
#include "device_config.h"
#include "hardware.h"
#include "pins.h"

#include <Arduino.h>
#include <WiFi.h>

enum ScaleLevel : uint8_t { SCALE_NONE = 0, SCALE_LOW, SCALE_NORMAL, SCALE_HIGH };

static uint32_t scaleLowSinceMs = 0;
static bool scaleArmed = true;
static uint32_t scaleCooldownUntilMs = 0;
static uint32_t scaleEventSeq = 0;

static void scaleFeedbackOk() {
  hardwareAllLedsOn();
  hardwareBeep(140);
  delay(60);
  hardwareBeep(200);
  hardwareAllLedsOff();
}

static void scaleFeedbackFail() {
  hardwareBeep(70);
  delay(50);
  hardwareBeep(70);
  delay(50);
  hardwareBeep(70);
}

static ScaleLevel readPressedLevel() {
  // Priorytet: low > normal > high przy jednoczesnym wciśnięciu.
  if (hardwareScaleLowPressedRaw()) return SCALE_LOW;
  if (hardwareScaleNormalPressedRaw()) return SCALE_NORMAL;
  if (hardwareScaleHighPressedRaw()) return SCALE_HIGH;
  return SCALE_NONE;
}

static const char *levelName(ScaleLevel level) {
  switch (level) {
    case SCALE_LOW:
      return "low";
    case SCALE_NORMAL:
      return "normal";
    case SCALE_HIGH:
      return "high";
    default:
      return "none";
  }
}

static const char *moodFromLevel(ScaleLevel level) {
  switch (level) {
    case SCALE_LOW:
      return "sad";
    case SCALE_NORMAL:
      return "neutral";
    case SCALE_HIGH:
      return "happy";
    default:
      return "neutral";
  }
}

static bool isVitalsType(const String &activityType) {
  String t = activityType;
  t.toUpperCase();
  return t == "BLOOD_PRESSURE" || t == "BLOOD_SUGAR" || t == "BP" || t == "GLUCOSE";
}

static const char *metricTypeFromActivity(const String &activityType) {
  String t = activityType;
  t.toUpperCase();
  if (t == "BLOOD_PRESSURE" || t == "BP") return "BP";
  return "GLUCOSE";
}

void scaleBegin() {
  hardwareScaleBegin();
  scaleLowSinceMs = 0;
  scaleArmed = true;
  scaleCooldownUntilMs = 0;
}

bool scalePoll(DeviceConfig &cfg, bool alarmActive, bool moodPromptActive,
               const String &scheduleId, const String &activityType) {
  const uint32_t now = millis();
  const ScaleLevel pressed = readPressedLevel();

  if (pressed == SCALE_NONE) {
    scaleLowSinceMs = 0;
    scaleArmed = true;
    return false;
  }

  if (scaleLowSinceMs == 0) {
    scaleLowSinceMs = now;
    return false;
  }
  if ((now - scaleLowSinceMs) < SCALE_DEBOUNCE_MS) {
    return false;
  }
  if (!scaleArmed) {
    return false;
  }
  if ((int32_t)(now - scaleCooldownUntilMs) < 0) {
    Serial.println(F("SCALE cooldown"));
    scaleArmed = false;
    return false;
  }

  const bool vitalsCtx = alarmActive && isVitalsType(activityType);
  if (!moodPromptActive && !vitalsCtx) {
    Serial.println(F("SCALE ignored (no mood/vitals context)"));
    scaleArmed = false;
    scaleCooldownUntilMs = now + 400;
    return false;
  }

  scaleArmed = false;
  scaleCooldownUntilMs = now + SCALE_COOLDOWN_MS;
  scaleEventSeq++;

  Serial.printf("SCALE press level=%s seq=%lu mood=%d vitals=%d type=%s\n",
                levelName(pressed), (unsigned long)scaleEventSeq,
                moodPromptActive ? 1 : 0, vitalsCtx ? 1 : 0,
                activityType.c_str());

  // Natychmiast wycisz alarm (jak po confirm leku) — zanim pójdzie HTTP.
  hardwareBuzzerOff();

  if (!cfg.configured || cfg.deviceSecret.length() == 0) {
    Serial.println(F("SCALE not claimed"));
    scaleFeedbackFail();
    return false;
  }
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println(F("SCALE no WiFi"));
    scaleFeedbackFail();
    return false;
  }

  char eventId[48];
  snprintf(eventId, sizeof(eventId), "scale-%lu-%lu", (unsigned long)now,
           (unsigned long)scaleEventSeq);

  String err;

  if (moodPromptActive) {
    const char *mood = moodFromLevel(pressed);
    Serial.printf("SCALE POST mood=%s\n", mood);
    if (apiMood(cfg, mood, String(eventId), err)) {
      Serial.println(F("SCALE mood OK"));
      scaleFeedbackOk();
      return true;
    }
    Serial.print(F("SCALE mood FAIL: "));
    Serial.println(err);
    scaleFeedbackFail();
    return false;
  }

  const char *metricType = metricTypeFromActivity(activityType);
  const char *level = levelName(pressed);
  Serial.printf("SCALE POST metric type=%s level=%s sched=%s\n", metricType, level,
                scheduleId.c_str());
  if (apiMetric(cfg, metricType, level, scheduleId, String(eventId), err)) {
    Serial.println(F("SCALE metric OK"));
    scaleFeedbackOk();
    return true;
  }

  Serial.print(F("SCALE metric FAIL: "));
  Serial.println(err);
  scaleFeedbackFail();
  return false;
}
