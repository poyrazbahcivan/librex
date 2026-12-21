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
#include <Fonts/FreeSansBold12pt7b.h>
#include <Fonts/FreeSansBold9pt7b.h>
#include <Fonts/FreeSans9pt7b.h>
#include <string>

#include "config.h"
#include "layout.h"

GxEPD2_BW<GxEPD2_420_GDEY042T81, GxEPD2_420_GDEY042T81::HEIGHT> display(
    GxEPD2_420_GDEY042T81(LX_PIN_CS, LX_PIN_DC, LX_PIN_RST, LX_PIN_BUSY));

RTC_DATA_ATTR int failures = 0;  // survives deep sleep

struct Book { std::string title, author; long page = 0, pages = 1; };
struct State {
  std::string name;
  Book books[lx::MAX_BOOKS];
  int nBooks = 0;
  bool hasGoal = false;
  std::string goalKind;
  long target = 0, done = 0;
  double expected = 0;
  long refresh = 1800;
};

static int textWidth(const std::string& s) {
  int16_t x1, y1;
  uint16_t w, h;
  display.getTextBounds(s.c_str(), 0, 0, &x1, &y1, &w, &h);
  return w;
}

static void text(int x, int y, const GFXfont* f, const std::string& s, int maxW) {
  display.setFont(f);
  display.setCursor(x, y);
  display.print(lx::fitToWidth(s, maxW, textWidth).c_str());
}

static void textRight(int xRight, int y, const GFXfont* f, const std::string& s) {
  display.setFont(f);
  display.setCursor(xRight - textWidth(s), y);
  display.print(s.c_str());
}

// One line: track, filled part up to the dot, start/end rings, and the dot with a white ring.
static void metroLine(int x0, int x1, int y, long value, long total) {
  const int dx = lx::dotX(x0, x1, value, total);
  display.fillRect(x0, y - 2, x1 - x0, 5, GxEPD_BLACK);                     // track
  for (int r = 6; r >= 4; r--) display.drawCircle(x0, y, r, GxEPD_BLACK);   // start ring
  display.fillCircle(x1, y, 3, GxEPD_WHITE);
  for (int r = 6; r >= 4; r--) display.drawCircle(x1, y, r, GxEPD_BLACK);   // end ring
  display.fillCircle(dx, y, 11, GxEPD_WHITE);                               // dot's white ring
  display.fillCircle(dx, y, 8, GxEPD_BLACK);                                // you are here
}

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
  if (err || doc["v"] != 1) { Serial.printf("json: %s\n", err.c_str()); return false; }

  s.name = doc["name"] | "";
  s.refresh = doc["refresh_s"] | 1800L;
  for (JsonObject b : doc["reading"].as<JsonArray>()) {
    if (s.nBooks >= lx::MAX_BOOKS) break;
    Book& bk = s.books[s.nBooks++];
    bk.title = b["title"] | "";
    bk.author = b["author"] | "";
    bk.page = b["page"] | 0L;
    bk.pages = b["pages"] | 1L;
  }
  JsonObject g = doc["goal"];
  if (!g.isNull()) {
    s.hasGoal = true;
    s.goalKind = g["kind"] | "books";
    s.target = g["target"] | 0L;
    s.done = g["done"] | 0L;
    s.expected = g["expected"] | 0.0;
  }
  return true;
}

static int batteryPercent() {
  if (LX_PIN_VBAT < 0) return -1;
  const float v = analogReadMilliVolts(LX_PIN_VBAT) * 2 / 1000.0f;  // 1:2 divider
  return constrain(static_cast<int>((v - 3.3f) / (4.2f - 3.3f) * 100), 0, 100);
}

static void draw(const State& s, bool ok) {
  display.setRotation(0);
  display.setTextColor(GxEPD_BLACK);
  display.setFullWindow();
  display.firstPage();
  do {
    display.fillScreen(GxEPD_WHITE);
    // Header: logo mark, title, battery.
    display.fillRect(lx::MARGIN, 22, 18, 5, GxEPD_BLACK);
    display.fillCircle(lx::MARGIN + 24, 24, 6, GxEPD_BLACK);
    display.fillCircle(lx::MARGIN + 24, 24, 3, GxEPD_WHITE);
    text(lx::MARGIN + 38, 30, &FreeSansBold12pt7b, ok ? "Now reading" : "Librex", 220);
    const int bat = batteryPercent();
    if (bat >= 0) textRight(lx::W - lx::MARGIN, 30, &FreeSans9pt7b, std::to_string(bat) + "%");
    display.drawFastHLine(0, 40, lx::W, GxEPD_BLACK);

    if (!ok) {
      text(lx::MARGIN, 110, &FreeSansBold9pt7b, "Could not reach Librex.", 360);
      text(lx::MARGIN, 134, &FreeSans9pt7b, failures > 2 ? "Check Wi-Fi and the API key." : "Retrying soon.", 360);
    } else if (s.nBooks == 0) {
      text(lx::MARGIN, 110, &FreeSansBold9pt7b, "Nothing on the line right now.", 360);
      text(lx::MARGIN, 134, &FreeSans9pt7b, "Start a book on Librex and it appears here.", 360);
    }

    for (int i = 0; ok && i < s.nBooks; i++) {
      const Book& b = s.books[i];
      const int top = lx::bookTop(i, s.nBooks, s.hasGoal);
      const std::string pg = "p. " + std::to_string(b.page) + " / " + std::to_string(b.pages);
      display.setFont(&FreeSans9pt7b);
      const int pgW = textWidth(pg);
      text(lx::MARGIN, top + 20, &FreeSansBold9pt7b, b.title, lx::W - 2 * lx::MARGIN - pgW - 12);
      textRight(lx::W - lx::MARGIN, top + 20, &FreeSans9pt7b, pg);
      text(lx::MARGIN, top + 38, &FreeSans9pt7b, b.author, 300);
      metroLine(lx::LINE_X0, lx::LINE_X1, top + 56, b.page, b.pages);
    }

    if (ok && s.hasGoal) {
      const int y = lx::H - 66;
      display.drawFastHLine(0, y, lx::W, GxEPD_BLACK);
      const std::string label = std::to_string(s.done) + " of " + std::to_string(s.target) + " " + s.goalKind;
      text(lx::MARGIN, y + 22, &FreeSansBold9pt7b, label, 240);
      textRight(lx::W - lx::MARGIN, y + 22, &FreeSans9pt7b, lx::paceText(s.done, s.expected));
      const int ly = y + 46;
      metroLine(lx::LINE_X0, lx::LINE_X1, ly, s.done, s.target);
      // Even-pace tick: where you would be today reading at a steady rate.
      const int px = lx::dotX(lx::LINE_X0, lx::LINE_X1, std::lround(s.expected), s.target);
      display.fillRect(px - 1, ly - 14, 3, 9, GxEPD_BLACK);
    }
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
