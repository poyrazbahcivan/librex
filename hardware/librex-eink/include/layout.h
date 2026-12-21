// Librex e-ink display: layout math with no Arduino dependencies, so it is unit-tested on the host
// (test/test_layout.cpp, `make test`). Everything the panel draws is positioned by these functions.
#pragma once
#include <algorithm>
#include <cmath>
#include <functional>
#include <string>

namespace lx {

// Panel geometry (Waveshare / Good Display 4.2", 400 x 300, landscape).
constexpr int W = 400;
constexpr int H = 300;
constexpr int MARGIN = 16;
constexpr int LINE_X0 = MARGIN + 8;           // leave room for the start ring
constexpr int LINE_X1 = W - MARGIN - 8;       // and the end ring
constexpr int MAX_BOOKS = 3;

// Rows inside one book slot (offsets from bookTop). A slot is 60 px with three books and a goal,
// so everything below must end by +59: the halo spans LINE_DY +/- HALO_R.
constexpr int TITLE_DY = 17;   // title and page count baseline
constexpr int AUTHOR_DY = 33;  // author baseline (descenders reach about +37)
constexpr int LINE_DY = 48;    // track centre
constexpr int DOT_R = 7;
constexpr int HALO_R = 10;

/** x of the "you are here" dot for page/pages on a line from x0 to x1. Clamped; pages <= 0 puts it at the start. */
inline int dotX(int x0, int x1, long page, long pages) {
  if (pages <= 0 || x1 <= x0) return x0;
  const double f = std::clamp(static_cast<double>(page) / static_cast<double>(pages), 0.0, 1.0);
  return x0 + static_cast<int>(std::lround(f * (x1 - x0)));
}

/** Top y of book slot i when n books share the area above the goal strip. */
inline int bookTop(int i, int n, bool hasGoal) {
  const int top = 44;                          // below the header
  const int bottom = hasGoal ? H - 74 : H - 8;
  const int count = std::clamp(n, 1, MAX_BOOKS);
  const int slot = (bottom - top) / count;
  return top + std::clamp(i, 0, count - 1) * slot;
}

/** Shortens text with "..." until measure(text) fits in maxWidth. measure is the font's pixel width. */
inline std::string fitToWidth(const std::string& s, int maxWidth, const std::function<int(const std::string&)>& measure) {
  if (measure(s) <= maxWidth) return s;
  std::string base = s;
  while (!base.empty()) {
    base.pop_back();
    while (!base.empty() && base.back() == ' ') base.pop_back();
    const std::string t = base + "...";
    if (measure(t) <= maxWidth) return t;
  }
  return measure("...") <= maxWidth ? "..." : "";
}

/** Whole units ahead (+) or behind (-) an even pace. Rounds toward zero so "0" means on pace. */
inline int paceDelta(double done, double expected) {
  return static_cast<int>(std::trunc(done - expected));
}

/** "3 ahead", "2 behind", "on pace". */
inline std::string paceText(double done, double expected) {
  const int d = paceDelta(done, expected);
  if (d == 0) return "on pace";
  return std::to_string(std::abs(d)) + (d > 0 ? " ahead" : " behind");
}

/**
 * Seconds to deep-sleep before the next refresh. A good fetch follows the server's hint, clamped to
 * 5 min .. 24 h. Failures back off exponentially from 1 min to 1 h so a dead network does not drain the battery.
 */
inline long sleepSeconds(bool ok, long serverHint, int consecutiveFailures) {
  if (ok) return std::clamp(serverHint > 0 ? serverHint : 1800L, 300L, 86400L);
  const int f = std::clamp(consecutiveFailures, 0, 6);
  return std::min(60L << f, 3600L);
}

}  // namespace lx
