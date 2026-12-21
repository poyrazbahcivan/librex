// Renders real frames with the firmware's own drawing code (include/render.h) into an off-screen
// 400x300 1-bit canvas, checks key pixels, and writes .build/frame-*.pbm for a visual check.
#include <cassert>
#include <cstdio>
#include <fstream>
#include <sstream>
#include "../include/render.h"

using namespace lx;

static void save(const GFXcanvas1& c, const char* path) {
  std::ofstream o(path, std::ios::binary);
  o << "P1\n" << W << " " << H << "\n";
  for (int y = 0; y < H; y++) {
    for (int x = 0; x < W; x++) o << (c.getPixel(x, y) ? '1' : '0');
    o << '\n';
  }
}

static int inkIn(const GFXcanvas1& c, int x0, int y0, int x1, int y1) {
  int n = 0;
  for (int y = y0; y < y1; y++)
    for (int x = x0; x < x1; x++) n += c.getPixel(x, y);
  return n;
}

static State fixture() {
  std::ifstream f("test/fixtures/display.json");
  std::stringstream b;
  b << f.rdbuf();
  JsonDocument doc;
  assert(!deserializeJson(doc, b.str()));
  State s;
  assert(readPayload(doc, s));
  return s;
}

int main() {
  const Ink ink{1, 0};  // canvas: 1 = black ink

  {  // Three books and a goal, from a real server payload.
    GFXcanvas1 c(W, H);
    Painter p(c, ink);
    const State s = fixture();
    p.frame(s, true, 0, 87);
    save(c, ".build/frame-reading.pbm");
    for (int i = 0; i < s.nBooks; i++) {
      const int y = bookTop(i, s.nBooks, true) + LINE_DY;
      const int dx = dotX(LINE_X0, LINE_X1, s.books[i].page, s.books[i].pages);
      assert(c.getPixel(dx, y));                   // dot centre is ink
      assert(!c.getPixel(dx, y - HALO_R + 1));      // white halo around it
      assert(c.getPixel((LINE_X0 + dx) / 2, y));   // track before the dot
      assert(!c.getPixel(LINE_X0, y));             // start ring is hollow
      assert(inkIn(c, MARGIN, y - LINE_DY + 4, W - MARGIN, y - LINE_DY + TITLE_DY) > 50);  // title drawn
      // At least 6 white rows between this dot and the next title's ascenders (or the goal divider).
      const bool last = i + 1 == s.nBooks;
      const int next = last ? H - 66 : bookTop(i + 1, s.nBooks, true) + 3;
      assert(next - (y + DOT_R + 1) >= 6);
      assert(inkIn(c, 0, y + DOT_R + 1, W, next) == 0);
    }
    // Goal line and its pace tick.
    const int gy = H - 20;
    assert(c.getPixel(dotX(LINE_X0, LINE_X1, s.done, s.target), gy));
    // Nothing touches the outer 4 px except the full-width rules at y=40 and the goal divider.
    for (int y = 0; y < H; y++) {
      if (y == 40 || y == H - 66) continue;
      assert(!c.getPixel(0, y) && !c.getPixel(W - 1, y));
    }
    assert(inkIn(c, 0, 0, W, 4) == 0 && inkIn(c, 0, H - 4, W, H) == 0);
  }
  {  // Long titles are shortened inside their column, never past the page count.
    GFXcanvas1 c(W, H);
    Painter p(c, ink);
    State s;
    s.nBooks = 1;
    s.books[0] = {"The Absolutely Enormous and Very Long Title That Will Not Fit", "Someone", 999, 1000};
    p.frame(s, true, 0, -1);
    save(c, ".build/frame-long.pbm");
    c.setFont(&FreeSans9pt7b);
    int16_t x1, y1;
    uint16_t pw, ph;
    c.getTextBounds("p. 999 / 1000", 0, 0, &x1, &y1, &pw, &ph);
    const int top = bookTop(0, 1, false);
    assert(inkIn(c, W - MARGIN - pw - 10, top + 4, W - MARGIN - pw - 2, top + 22) == 0);  // gap before page count
  }
  {  // Empty library and the error screen.
    GFXcanvas1 c(W, H);
    Painter p(c, ink);
    p.frame(State{}, true, 0, -1);
    save(c, ".build/frame-empty.pbm");
    assert(inkIn(c, MARGIN, 90, W, 140) > 100);
    p.frame(State{}, false, 3, 12);
    save(c, ".build/frame-error.pbm");
    assert(inkIn(c, MARGIN, 90, W, 140) > 100);
  }
  std::puts("render: all tests passed");
  return 0;
}
