// Host tests for include/payload.h: the same parsing code the ESP32 runs, fed a real server payload
// (test/fixtures/display.json, made by scripts/display-fixture.ts) and hand-written edge cases.
#include <cassert>
#include <cstdio>
#include <fstream>
#include <sstream>
#include "../include/payload.h"

static bool parse(const std::string& json, lx::State& s) {
  JsonDocument doc;
  if (deserializeJson(doc, json)) return false;
  return lx::readPayload(doc, s);
}

int main() {
  std::ifstream f("test/fixtures/display.json");
  assert(f && "run from hardware/librex-eink");
  std::stringstream buf;
  buf << f.rdbuf();

  lx::State s;
  assert(parse(buf.str(), s));
  assert(s.name == "Demo reader");
  assert(s.nBooks == 3);
  assert(s.books[0].title == "The Lightning Thief" && s.books[0].page == 238 && s.books[0].pages == 384);
  assert(s.hasGoal && s.goalKind == "books" && s.target == 24 && s.done == 14);
  assert(s.refresh == 1800);
  for (int i = 0; i < s.nBooks; i++) {
    for (char c : s.books[i].title) assert(c >= 0x20 && c <= 0x7e);  // the server folds to ASCII
    assert(lx::dotX(lx::LINE_X0, lx::LINE_X1, s.books[i].page, s.books[i].pages) >= lx::LINE_X0);
  }

  // Wrong version: refuse rather than draw garbage.
  assert(!parse(R"({"v":2,"name":"x","reading":[]})", s));
  // Malformed JSON.
  assert(!parse(R"({"v":1,"reading":[)", s));
  // No goal, no books, missing fields fall back to safe defaults.
  assert(parse(R"({"v":1})", s));
  assert(s.nBooks == 0 && !s.hasGoal && s.refresh == 1800 && s.name.empty());
  // More than three books are capped; zero or negative page counts never reach the divider.
  assert(parse(R"({"v":1,"reading":[{"title":"a","pages":0},{"title":"b","pages":-5},{"title":"c"},{"title":"d"}]})", s));
  assert(s.nBooks == 3 && s.books[0].pages == 1 && s.books[1].pages == 1 && s.books[2].pages == 1);
  // Parsing again resets earlier state.
  assert(parse(R"({"v":1,"goal":{"kind":"pages","target":5000,"done":1200,"expected":4800.5}})", s));
  assert(s.nBooks == 0 && s.hasGoal && s.goalKind == "pages" && lx::paceText(s.done, s.expected) == "3600 behind");

  std::puts("payload: all tests passed");
  return 0;
}
