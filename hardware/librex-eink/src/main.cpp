// Librex e-ink display firmware (ESP32 + 4.2" 400x300 black/white e-paper).
// Wakes, joins Wi-Fi, fetches GET /api/v1/me/display over TLS, draws each book as a metro line with
// your dot on it plus the yearly goal line with today's even-pace mark, then deep-sleeps. E-paper keeps
// the image with no power, so the board draws only microamps between refreshes.
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <GxEPD2_BW.h>
#include <string>

#include "config.h"
#include "layout.h"
#include "payload.h"
#include "render.h"

GxEPD2_BW<GxEPD2_420_GDEY042T81, GxEPD2_420_GDEY042T81::HEIGHT> display(
    GxEPD2_420_GDEY042T81(LX_PIN_CS, LX_PIN_DC, LX_PIN_RST, LX_PIN_BUSY));

RTC_DATA_ATTR int failures = 0;  // survives deep sleep

using lx::Book;
using lx::State;

static bool fetch(State& s) {
  WiFi.mode(WIFI_STA);
  WiFi.begin(LX_WIFI_SSID, LX_WIFI_PASSWORD);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);  // 10 s budget
  if (WiFi.status() != WL_CONNECTED) { Serial.println("wifi: timeout"); return false; }

  WiFiClientSecure client;
  client.setCACert(LX_ROOT_CA);
  client.setTimeout(10);
  HTTPClient http;
  http.useHTTP10(true);  // no chunked encoding, so the JSON can be parsed straight from the stream
  http.setTimeout(10000);
  if (!http.begin(client, String(LX_HOST) + "/api/v1/me/display")) return false;
  http.addHeader("Authorization", String("Bearer ") + LX_API_KEY);
  const int code = http.GET();
  if (code != 200) { Serial.printf("http: %d\n", code); http.end(); return false; }

  JsonDocument doc;
  const DeserializationError err = deserializeJson(doc, http.getStream());
  http.end();
  if (err) { Serial.printf("json: %s\n", err.c_str()); return false; }
  if (!lx::readPayload(doc, s)) { Serial.println("json: unknown payload version"); return false; }

  return true;
}

static int batteryPercent() {
  if (LX_PIN_VBAT < 0) return -1;
  const float v = analogReadMilliVolts(LX_PIN_VBAT) * 2 / 1000.0f;  // 1:2 divider
  return constrain(static_cast<int>((v - 3.3f) / (4.2f - 3.3f) * 100), 0, 100);
}

static void draw(const State& s, bool ok) {
  display.setRotation(0);
  display.setFullWindow();
  lx::Painter p(display, {GxEPD_BLACK, GxEPD_WHITE});
  const int battery = batteryPercent();
  display.firstPage();
  do {
    p.frame(s, ok, failures, battery);
  } while (display.nextPage());
  display.hibernate();
}

void setup() {
  Serial.begin(115200);
  display.init(115200, true, 2, false);
  State s;
  const bool ok = fetch(s);
  failures = ok ? 0 : failures + 1;
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);
  // Keep the last good picture on a single transient failure: e-paper holds it for free.
  if (ok || failures >= 3) draw(s, ok);
  const long secs = lx::sleepSeconds(ok, s.refresh, failures);
  Serial.printf("sleeping %ld s\n", secs);
  esp_sleep_enable_timer_wakeup(static_cast<uint64_t>(secs) * 1000000ULL);
  esp_deep_sleep_start();
}

void loop() {}
