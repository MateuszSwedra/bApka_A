#include "api_client.h"
#include "device_config.h"
#include "wifi_mac.h"
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

static String trimSlash(String base) {
  while (base.endsWith("/")) {
    base.remove(base.length() - 1);
  }
  return base;
}

static bool urlIsHttps(const String &url) {
  String lower = url;
  lower.toLowerCase();
  return lower.startsWith("https://");
}

bool wifiConnect(const DeviceConfig &cfg) {
  wifiPrepareStaMode();
  WiFi.disconnect(false, false);
  delay(300);

  Serial.printf("WiFi connecting to '%s'\n", cfg.wifiSsid.c_str());
  Serial.printf("pass len=%d\n", cfg.wifiPass.length());

  WiFi.begin(cfg.wifiSsid.c_str(), cfg.wifiPass.c_str());

  const uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED) {
    if (millis() - start > WIFI_CONNECT_TIMEOUT_MS) {
      Serial.printf("WiFi FAIL status=%d\n", (int)WiFi.status());
      return false;
    }
    Serial.printf(" status=%d\n", (int)WiFi.status());
    delay(1000);
  }

  Serial.print(F("WiFi OK, IP="));
  Serial.println(WiFi.localIP());
  return true;
}

static bool httpExchange(
    const char *method,
    const String &url,
    const String &bearer,
    const String &body,
    int &statusCode,
    String &responseBody,
    String &errorOut) {
  Serial.printf("API %s %s\n", method, url.c_str());

  HTTPClient http;
  http.setTimeout(20000);
  http.setReuse(false);

  WiFiClientSecure secureClient;
  WiFiClient plainClient;
  bool began = false;

  if (urlIsHttps(url)) {
    secureClient.setInsecure();
    began = http.begin(secureClient, url);
  } else {
    began = http.begin(plainClient, url);
  }

  if (!began) {
    errorOut = "http.begin failed";
    return false;
  }

  if (bearer.length() > 0) {
    http.addHeader("Authorization", "Bearer " + bearer);
  }

  if (strcmp(method, "POST") == 0) {
    http.addHeader("Content-Type", "application/json");
    statusCode = http.POST(body);
  } else {
    statusCode = http.GET();
  }

  responseBody = http.getString();
  http.end();

  if (statusCode < 200 || statusCode >= 300) {
    errorOut = "HTTP " + String(statusCode) + ": " + responseBody;
    return false;
  }
  return true;
}

bool apiClaim(DeviceConfig &cfg, const String &claimToken, String &errorOut) {
  const String url = trimSlash(cfg.apiBaseUrl) + "/iot/devices/claim";
  JsonDocument doc;
  doc["claimToken"] = claimToken;
  if (cfg.publicId.length() > 0) {
    doc["publicId"] = cfg.publicId;
  }
  String body;
  serializeJson(doc, body);

  int code = 0;
  String resp;
  if (!httpExchange("POST", url, "", body, code, resp, errorOut)) {
    return false;
  }

  JsonDocument out;
  DeserializationError err = deserializeJson(out, resp);
  if (err) {
    errorOut = String("JSON claim: ") + err.c_str();
    return false;
  }

  const char *secret = out["deviceSecret"];
  if (!secret || !*secret) {
    errorOut = "Brak deviceSecret w odpowiedzi";
    return false;
  }

  cfg.deviceSecret = secret;
  if (out["deviceId"].is<const char *>()) {
    cfg.deviceId = out["deviceId"].as<const char *>();
  }
  if (out["publicId"].is<const char *>()) {
    cfg.publicId = out["publicId"].as<const char *>();
  }
  cfg.configured = true;
  return true;
}

bool apiGetState(const DeviceConfig &cfg, DeviceState &state, String &errorOut) {
  const String url = trimSlash(cfg.apiBaseUrl) + "/iot/device/me/state";
  int code = 0;
  String resp;
  if (!httpExchange("GET", url, cfg.deviceSecret, "", code, resp, errorOut)) {
    state.ok = false;
    return false;
  }

  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, resp);
  if (err) {
    errorOut = String("JSON state: ") + err.c_str();
    state.ok = false;
    return false;
  }

  state.ok = true;
  state.rawJson = resp;
  state.weekday = doc["weekday"] | 0;
  state.shouldAlarm = doc["shouldAlarm"] | false;
  state.alarmScheduleId = "";
  state.alarmActivityType = "";
  state.moodPromptActive = false;

  JsonObject moodPrompt = doc["moodPrompt"].as<JsonObject>();
  if (!moodPrompt.isNull()) {
    state.moodPromptActive = moodPrompt["active"] | false;
  }

  JsonArray doses = doc["doses"].as<JsonArray>();
  if (!doses.isNull()) {
    for (JsonObject dose : doses) {
      if (dose["shouldAlarm"] | false) {
        const char *sid = dose["scheduleId"] | "";
        if (sid && sid[0]) {
          state.alarmScheduleId = sid;
          const char *atype = dose["activityType"] | "MEDICATION";
          state.alarmActivityType = atype;
          break;
        }
      }
    }
  }
  return true;
}

bool apiMarkDose(const DeviceConfig &cfg, const String &scheduleId,
                 const char *status, const String &clientEventId,
                 String &errorOut) {
  if (scheduleId.length() == 0) {
    errorOut = "Brak scheduleId";
    return false;
  }

  const String url =
      trimSlash(cfg.apiBaseUrl) + "/iot/device/me/doses/" + scheduleId + "/mark";
  JsonDocument doc;
  doc["status"] = status ? status : "TAKEN";
  if (clientEventId.length() >= 8) {
    doc["clientEventId"] = clientEventId;
  }
  String body;
  serializeJson(doc, body);

  int code = 0;
  String resp;
  return httpExchange("POST", url, cfg.deviceSecret, body, code, resp, errorOut);
}

bool apiSos(const DeviceConfig &cfg, const String &note, const String &clientEventId,
            String &errorOut) {
  const String url = trimSlash(cfg.apiBaseUrl) + "/iot/device/me/sos";
  JsonDocument doc;
  if (note.length() > 0) {
    doc["note"] = note;
  }
  if (clientEventId.length() >= 8) {
    doc["clientEventId"] = clientEventId;
  }
  String body;
  serializeJson(doc, body);

  int code = 0;
  String resp;
  return httpExchange("POST", url, cfg.deviceSecret, body, code, resp, errorOut);
}

bool apiMood(const DeviceConfig &cfg, const char *mood, const String &clientEventId,
             String &errorOut) {
  const String url = trimSlash(cfg.apiBaseUrl) + "/iot/device/me/mood";
  JsonDocument doc;
  doc["mood"] = mood ? mood : "neutral";
  if (clientEventId.length() >= 8) {
    doc["clientEventId"] = clientEventId;
  }
  String body;
  serializeJson(doc, body);

  int code = 0;
  String resp;
  return httpExchange("POST", url, cfg.deviceSecret, body, code, resp, errorOut);
}

bool apiMetric(const DeviceConfig &cfg, const char *type, const char *level,
               const String &scheduleId, const String &clientEventId,
               String &errorOut) {
  const String url = trimSlash(cfg.apiBaseUrl) + "/iot/device/me/metrics";
  JsonDocument doc;
  doc["type"] = type ? type : "GLUCOSE";
  doc["level"] = level ? level : "normal";
  if (scheduleId.length() > 0) {
    doc["scheduleId"] = scheduleId;
  }
  if (clientEventId.length() >= 8) {
    doc["clientEventId"] = clientEventId;
  }
  String body;
  serializeJson(doc, body);

  int code = 0;
  String resp;
  return httpExchange("POST", url, cfg.deviceSecret, body, code, resp, errorOut);
}
