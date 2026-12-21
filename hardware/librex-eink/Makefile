# Host-side tests for the layout math. Firmware builds use PlatformIO: `pio run`.
test:
	@mkdir -p .build
	g++ -std=c++17 -Wall -Wextra -Werror -O1 -fsanitize=address,undefined test/test_layout.cpp -o .build/test_layout
	./.build/test_layout
.PHONY: test
