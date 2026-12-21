// Minimal Arduino surface so Adafruit GFX compiles on the host for render tests. Not used on the device.
#pragma once
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <cmath>
using std::sin;
using std::cos;
#define radians(deg) ((deg) * 0.017453292519943295)
#include <string>
#include "Print.h"
#define optimistic_yield(x) ((void)0)
// Host memory is flat: PROGMEM is a no-op and the pgm readers are plain loads.
#define PROGMEM
#define pgm_read_byte(addr) (*(const unsigned char*)(addr))
#define pgm_read_word(addr) (*(const unsigned short*)(addr))
#define pgm_read_dword(addr) (*(const unsigned long*)(addr))
#define pgm_read_ptr(addr) (*(void* const*)(addr))
class __FlashStringHelper;
class String {
 public:
  String(const char* s = "") : s_(s) {}
  const char* c_str() const { return s_.c_str(); }
  unsigned length() const { return static_cast<unsigned>(s_.size()); }
  char charAt(unsigned i) const { return s_[i]; }
  char operator[](unsigned i) const { return s_[i]; }
 private:
  std::string s_;
};
