// Host tests for include/layout.h. Run: make test
#include <cassert>
#include <cstdio>
#include <string>
#include "../include/layout.h"

static int mono6(const std::string& s) { return static_cast<int>(s.size()) * 6; }  // 6 px per char

int main() {
  using namespace lx;
  // dotX
  assert(dotX(0, 100, 0, 200) == 0);
  assert(dotX(0, 100, 100, 200) == 50);
  assert(dotX(0, 100, 250, 200) == 100);   // past the end clamps
  assert(dotX(0, 100, -5, 200) == 0);      // negative clamps
  assert(dotX(10, 10, 5, 10) == 10);       // degenerate line
  assert(dotX(24, 376, 5, 0) == 24);       // unknown page count

  // bookTop: slots are ordered, inside the panel, and above the goal strip
  for (int n = 1; n <= 3; n++) {
    for (int i = 1; i < n; i++) assert(bookTop(i, n, true) > bookTop(i - 1, n, true));
    assert(bookTop(n - 1, n, true) < H - 74);
    assert(bookTop(0, n, false) >= 44);
  }
  assert(bookTop(5, 3, true) == bookTop(2, 3, true));  // index clamps

  // Rows fit in the tightest slot (three books and a goal) with the halo clear of the author line.
  {
    const int slot = bookTop(1, 3, true) - bookTop(0, 3, true);
    assert(LINE_DY + HALO_R < slot);
    assert(LINE_DY - HALO_R > AUTHOR_DY + 4);
  }

  // fitToWidth
  assert(fitToWidth("Dune", 100, mono6) == "Dune");
  assert(fitToWidth("The Hitchhiker's Guide to the Galaxy", 60, mono6) == "The Hit...");
  assert(mono6(fitToWidth("The Hitchhiker's Guide to the Galaxy", 60, mono6)) <= 60);
  assert(fitToWidth("Name of   the Wind", 66, mono6) == "Name of...");   // no "of   ..."
  assert(fitToWidth("Anything", 10, mono6) == "");

  // pace
  assert(paceText(12, 11.4) == "on pace");
  assert(paceText(15, 11.4) == "3 ahead");
  assert(paceText(9, 11.4) == "2 behind");

  // sleep schedule
  assert(sleepSeconds(true, 1800, 0) == 1800);
  assert(sleepSeconds(true, 10, 0) == 300);
  assert(sleepSeconds(true, 0, 0) == 1800);
  assert(sleepSeconds(true, 999999, 0) == 86400);
  assert(sleepSeconds(false, 1800, 0) == 60);
  assert(sleepSeconds(false, 1800, 3) == 480);
  assert(sleepSeconds(false, 1800, 20) == 3600);

  std::puts("layout: all tests passed");
  return 0;
}
