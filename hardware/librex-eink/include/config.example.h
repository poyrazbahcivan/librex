// Copy to include/config.h (git-ignored) and fill in. Never commit config.h: it holds your Wi-Fi password and API key.
#pragma once

#define LX_WIFI_SSID     "your-network"
#define LX_WIFI_PASSWORD "your-password"

// Origin of your Librex server, no trailing slash.
#define LX_HOST "https://lr.poyraz.us"

// A personal key from Settings > API keys (starts with lx_). The device can read and change your library,
// so create a key just for it and revoke it from Settings if the board is lost.
#define LX_API_KEY "lx_xxxxxxxx_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"

// Root certificate of the server's TLS chain, PEM. Print it with:
//   openssl s_client -connect lr.poyraz.us:443 -showcerts </dev/null 2>/dev/null | awk '/BEGIN/,/END/' 
// and paste the LAST certificate block. The firmware refuses to connect without it (no insecure mode).
#define LX_ROOT_CA \
  "-----BEGIN CERTIFICATE-----\n" \
  "...\n" \
  "-----END CERTIFICATE-----\n"

// Panel wiring (ESP32 DevKit, VSPI). SCK 18 and MOSI 23 are fixed by the hardware SPI bus.
#define LX_PIN_CS   5
#define LX_PIN_DC   17
#define LX_PIN_RST  16
#define LX_PIN_BUSY 4

// Optional: battery voltage through a 100k/100k divider on an ADC1 pin. -1 disables the battery readout.
#define LX_PIN_VBAT 35
