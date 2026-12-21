// Draws one frame of the display onto any Adafruit_GFX target: the GxEPD2 panel on the ESP32, or an
// off-screen GFXcanvas1 in the host test (test/test_render.cpp), which writes the frame as an image.
#pragma once
#include <Adafruit_GFX.h>
#include <Fonts/FreeSansBold12pt7b.h>
#include <Fonts/FreeSansBold9pt7b.h>
#include <Fonts/FreeSans9pt7b.h>
#include <string>
#include "layout.h"
#include "payload.h"

namespace lx {

struct Ink { uint16_t black, white; };

class Painter {
 public:
  Painter(Adafruit_GFX& d, Ink ink) : d_(d), ink_(ink) {}

  int width(const std::string& s) {
    int16_t x1, y1;
    uint16_t w, h;
    d_.getTextBounds(s.c_str(), 0, 0, &x1, &y1, &w, &h);
    return w;
  }
  void text(int x, int y, const GFXfont* f, const std::string& s, int maxW) {
    d_.setFont(f);
    const std::string t = fitToWidth(s, maxW, [this](const std::string& v) { return width(v); });
    d_.setCursor(x, y);
    d_.print(t.c_str());
  }
  void textRight(int xRight, int y, const GFXfont* f, const std::string& s) {
    d_.setFont(f);
    d_.setCursor(xRight - width(s), y);
    d_.print(s.c_str());
  }
  void ring(int x, int y) {
    d_.fillCircle(x, y, 6, ink_.white);
    for (int r = 6; r >= 4; r--) d_.drawCircle(x, y, r, ink_.black);
  }
  // One line: track, start and end rings, then the "you are here" dot with a white halo.
  void metroLine(int x0, int x1, int y, long value, long total) {
    const int dx = dotX(x0, x1, value, total);
    d_.fillRect(x0, y - 2, x1 - x0, 5, ink_.black);
    ring(x0, y);
    ring(x1, y);
    d_.fillCircle(dx, y, HALO_R, ink_.white);
    d_.fillCircle(dx, y, DOT_R, ink_.black);
  }

  /** ok: the last fetch worked. battery: percent, or -1 when not measured. */
  void frame(const State& s, bool ok, int failures, int battery) {
    d_.fillScreen(ink_.white);
    d_.setTextColor(ink_.black);
    d_.setTextWrap(false);
    // Header: logo mark, title, battery.
    d_.fillRect(MARGIN, 22, 18, 5, ink_.black);
    d_.fillCircle(MARGIN + 24, 24, 6, ink_.black);
    d_.fillCircle(MARGIN + 24, 24, 3, ink_.white);
    text(MARGIN + 38, 30, &FreeSansBold12pt7b, ok ? "Now reading" : "Librex", 220);
    if (battery >= 0) textRight(W - MARGIN, 30, &FreeSans9pt7b, std::to_string(battery) + "%");
    d_.drawFastHLine(0, 40, W, ink_.black);

    if (!ok) {
      text(MARGIN, 110, &FreeSansBold9pt7b, "Could not reach Librex.", W - 2 * MARGIN);
      text(MARGIN, 134, &FreeSans9pt7b, failures > 2 ? "Check Wi-Fi and the API key." : "Retrying soon.", W - 2 * MARGIN);
      return;
    }
    if (s.nBooks == 0) {
      text(MARGIN, 110, &FreeSansBold9pt7b, "Nothing on the line right now.", W - 2 * MARGIN);
      text(MARGIN, 134, &FreeSans9pt7b, "Start a book on Librex and it appears here.", W - 2 * MARGIN);
    }
    for (int i = 0; i < s.nBooks; i++) {
      const Book& b = s.books[i];
      const int top = bookTop(i, s.nBooks, s.hasGoal);
      const std::string pg = "p. " + std::to_string(b.page) + " / " + std::to_string(b.pages);
      d_.setFont(&FreeSans9pt7b);
      const int pgW = width(pg);
      text(MARGIN, top + TITLE_DY, &FreeSansBold9pt7b, b.title, W - 2 * MARGIN - pgW - 12);
      textRight(W - MARGIN, top + TITLE_DY, &FreeSans9pt7b, pg);
      text(MARGIN, top + AUTHOR_DY, &FreeSans9pt7b, b.author, W - 2 * MARGIN);
      metroLine(LINE_X0, LINE_X1, top + LINE_DY, b.page, b.pages);
    }
    if (s.hasGoal) {
      const int y = H - 66;
      d_.drawFastHLine(0, y, W, ink_.black);
      const std::string label = std::to_string(s.done) + " of " + std::to_string(s.target) + " " + s.goalKind;
      text(MARGIN, y + 22, &FreeSansBold9pt7b, label, 240);
      textRight(W - MARGIN, y + 22, &FreeSans9pt7b, paceText(s.done, s.expected));
      const int ly = y + 46;
      metroLine(LINE_X0, LINE_X1, ly, s.done, s.target);
      // Even-pace tick: where a steady reader would be today.
      const int px = dotX(LINE_X0, LINE_X1, static_cast<long>(s.expected + 0.5), s.target);
      d_.fillRect(px - 1, ly - 14, 3, 9, ink_.black);
    }
  }

 private:
  Adafruit_GFX& d_;
  Ink ink_;
};

}  // namespace lx
