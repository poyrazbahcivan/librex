# Host-side tests for the firmware's layout and parsing code. Firmware builds use PlatformIO: `pio run`.
# Parsing tests use the ArduinoJson that PlatformIO installs: run `pio pkg install` once first.
ARDUINOJSON ?= .pio/libdeps/esp32dev/ArduinoJson/src
GFX ?= .pio/libdeps/esp32dev/Adafruit GFX Library/src
CXXFLAGS = -std=c++17 -Wall -Wextra -Werror -O1 -fsanitize=address,undefined

test:
	@mkdir -p .build
	g++ $(CXXFLAGS) test/test_layout.cpp -o .build/test_layout
	./.build/test_layout
	@test -d $(ARDUINOJSON) || { echo "ArduinoJson not found: run 'pio pkg install' first"; exit 1; }
	# -Wno-maybe-uninitialized: GCC false positive inside ArduinoJson templates under -fsanitize
	g++ $(CXXFLAGS) -Wno-maybe-uninitialized -isystem $(ARDUINOJSON) test/test_payload.cpp -o .build/test_payload
	./.build/test_payload
	@# Render the real drawing code with Adafruit GFX's off-screen canvas, using a small Arduino shim.
	g++ $(CXXFLAGS) -Wno-maybe-uninitialized -Wno-unused-parameter -Wno-sign-compare -Wno-missing-field-initializers -DARDUINO=100 -DARDUINOJSON_ENABLE_ARDUINO_STRING=0 -DARDUINOJSON_ENABLE_ARDUINO_STREAM=0 \
	  -DARDUINOJSON_ENABLE_ARDUINO_PRINT=0 -DARDUINOJSON_ENABLE_PROGMEM=0 \
	  -Itest/host -isystem $(ARDUINOJSON) -isystem "$(GFX)" test/test_render.cpp "$(GFX)/Adafruit_GFX.cpp" -o .build/test_render
	./.build/test_render
	python3 test/pbm_to_png.py .build/frame-*.pbm
.PHONY: test
