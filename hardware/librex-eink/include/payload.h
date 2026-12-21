// Parses GET /api/v1/me/display into plain structs. ArduinoJson only (no Arduino APIs), so the exact
// parsing code that runs on the ESP32 is also tested on the host against real server responses.
#pragma once
#include <ArduinoJson.h>
#include <string>
#include "layout.h"

namespace lx {

struct Book { std::string title, author; long page = 0, pages = 1; };

struct State {
  std::string name;
  Book books[MAX_BOOKS];
  int nBooks = 0;
  bool hasGoal = false;
  std::string goalKind;
  long target = 0, done = 0;
  double expected = 0;
  long refresh = 1800;
};

/** Fills s from a parsed payload. Returns false for an unknown payload version. */
inline bool readPayload(JsonDocument& doc, State& s) {
  if (doc["v"] != 1) return false;
  s = State{};
  s.name = doc["name"] | "";
  s.refresh = doc["refresh_s"] | 1800L;
  for (JsonObject b : doc["reading"].as<JsonArray>()) {
    if (s.nBooks >= MAX_BOOKS) break;
    Book& bk = s.books[s.nBooks++];
    bk.title = b["title"] | "";
    bk.author = b["author"] | "";
    bk.page = b["page"] | 0L;
    bk.pages = b["pages"] | 1L;
    if (bk.pages < 1) bk.pages = 1;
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

}  // namespace lx
