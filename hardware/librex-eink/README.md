# Librex desk display

A battery e-paper display that shows the books you are reading as metro lines, with your dot at your page, and your yearly goal against an even-pace mark. It runs on an ESP32 and reads the Librex API.

The ESP32 wakes, connects to Wi-Fi, makes one TLS request to `GET /api/v1/me/display`, redraws the panel and goes back to deep sleep. E-paper keeps the image without power, so the board is idle between refreshes. By default it refreshes every 30 minutes; the server sets that interval in `refresh_s`.

## Parts

| Part | Notes |
| --- | --- |
| ESP32 DevKit (WROOM-32) | Any ESP32 board with Wi-Fi and hardware SPI works |
| 4.2" 400 x 300 black/white e-paper with SPI driver board | Good Display GDEY042T81 or the Waveshare 4.2" module with the same controller |
| LiPo cell with charger board, optional | For the battery readout, add a 100k/100k divider to GPIO 35 |

## Wiring

| Panel | ESP32 |
| --- | --- |
| VCC | 3V3 |
| GND | GND |
| DIN (MOSI) | GPIO 23 |
| CLK (SCK) | GPIO 18 |
| CS | GPIO 5 |
| DC | GPIO 17 |
| RST | GPIO 16 |
| BUSY | GPIO 4 |

Change the pins in `include/config.h` if your board differs. SCK and MOSI follow the hardware VSPI bus.

## Set up

1. On Librex, open Settings, create an API key named after the device, and copy it.
2. `cp include/config.example.h include/config.h` and fill in Wi-Fi, host, key and the server's root certificate (the file shows the `openssl` command). The firmware has no insecure TLS mode.
3. With [PlatformIO](https://platformio.org): `pio run -t upload`, then `pio device monitor` to watch it fetch and sleep.

## How it behaves

- **Network down:** the last good image stays on screen. Retries back off from 1 minute to 1 hour. After three failures in a row, the screen says what to check.
- **Long titles:** shortened to fit in pixels with the panel font, never cut mid-glyph.
- **Text:** the server folds titles to ASCII ("Les Misérables" becomes "Les Miserables") because the bitmap fonts have no accents.
- **Security:** the key lives only in the git-ignored `config.h`. Revoke it in Settings if the board is lost. The device sends no data other than the authenticated GET.

## Code

| File | What it does |
| --- | --- |
| `include/layout.h` | Pixel layout, text fitting, pace text and the sleep schedule. Plain C++ with no Arduino code |
| `test/test_layout.cpp` | Host tests for the layout code. `make test` runs them with AddressSanitizer and UBSan |
| `src/main.cpp` | Wi-Fi, TLS request, JSON parsing (ArduinoJson), drawing (GxEPD2) and deep sleep |

The server side is `lib/display.ts` (payload, ASCII folding, even-pace math), tested in `tests/unit/display.test.ts`. A live preview of your own panel is on the API page when you are signed in.

## Status

The layout code passes its host tests. The firmware has not yet been flashed to hardware. Current draw and battery life still need to be measured on a real board.
