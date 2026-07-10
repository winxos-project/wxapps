# SPDX-License-Identifier: MIT
# Copyright (c) 2026 WinX OS Project Contributors
#
# winx-speechd test runner.
# Usage:
#   make -C daemon/tests              # build + run all tests
#   WINX_MOCK_AUDIO=1 make -C daemon/tests test-ipc  # IPC socket smoke test
#   make -C daemon/tests test-config  # config env-var unit test

CXX     ?= clang++-18
CXXFLAGS := -std=c++20 -Wall -Wextra -I ../src
BUILD   := build

.DEFAULT_GOAL := all

.PHONY: all test test-config test-ipc clean

$(BUILD):
	mkdir -p $(BUILD)

$(BUILD)/test_config: test_config.cpp ../src/winx_speech.h | $(BUILD)
	$(CXX) $(CXXFLAGS) $< -o $@

# test_ipc_socket starts the daemon as a subprocess; daemon must be built first.
$(BUILD)/test_ipc_socket: test_ipc_socket.cpp | $(BUILD)
	$(CXX) $(CXXFLAGS) $< -o $@

all: $(BUILD)/test_config $(BUILD)/test_ipc_socket

test-config: $(BUILD)/test_config
	@echo "[test] test_config"
	$<

test-ipc: $(BUILD)/test_ipc_socket
	@echo "[test] test_ipc_socket (WINX_MOCK_AUDIO=1)"
	WINX_MOCK_AUDIO=1 WINX_SPEECH_DAEMON=../$(BUILD)/../../../build/winx-speechd $<

test: test-config test-ipc

clean:
	rm -rf $(BUILD)
