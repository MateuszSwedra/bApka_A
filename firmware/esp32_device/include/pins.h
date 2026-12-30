#pragma once

static const int LED_PINS[7] = {33, 25, 26, 27, 14, 12, 13};
static const int BUZZER_PIN = 32;
static const int FACTORY_RESET_PIN = 0;
static const int SOS_PIN = 4;
/** Przycisk potwierdzenia wzięcia leku (do GND, INPUT_PULLUP). */
static const int CONFIRM_PIN = 15;
/** Skala: za małe / w normie / za duże (humor lub vitals). */
static const int SCALE_LOW_PIN = 16;
static const int SCALE_NORMAL_PIN = 17;
static const int SCALE_HIGH_PIN = 18;

static const bool BUZZER_ACTIVE_LOW = true;
