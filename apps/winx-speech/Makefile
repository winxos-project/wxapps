# SPDX-License-Identifier: MIT
# Copyright (c) 2026 WinX OS Project Contributors

CC      ?= clang-18
CXX     ?= clang++-18
CMAKE   ?= cmake
NPROC   := $(shell nproc 2>/dev/null || echo 4)
BUILD   := build
DAEMON  := $(BUILD)/winx-speechd

# ---------------------------------------------------------------------------
# Paths to engine sources and build trees
# ---------------------------------------------------------------------------
# WINX_ROOT defaults to two levels above this Makefile (apps/winx-speech → /)
WINX_ROOT ?= $(realpath $(CURDIR)/../..)

WHISPER_SRC   := $(WINX_ROOT)/repos/whisper.cpp
WHISPER_BUILD := $(CURDIR)/engines/whisper.cpp/build
WHISPER_LIBS  := $(WHISPER_BUILD)/src/libwhisper.a \
                 $(WHISPER_BUILD)/ggml/src/libggml.a \
                 $(WHISPER_BUILD)/ggml/src/libggml-cpu.a \
                 $(WHISPER_BUILD)/ggml/src/libggml-base.a

PIPER_SRC   := $(WINX_ROOT)/repos/piper1-gpl/libpiper
PIPER_BUILD := $(CURDIR)/engines/piper/build
# libpiper.so is GPL3 — loaded via dlopen() at runtime, NOT linked here

CXXFLAGS := -std=c++20 -O2 -Wall -Wextra -Wpedantic \
            -fPIE -D_FORTIFY_SOURCE=2 \
            -I daemon/src \
            -I$(WHISPER_SRC)/include \
            -I$(WHISPER_SRC)/ggml/include \
            -I$(PIPER_SRC)/include \
            $(shell pkg-config --cflags libpipewire-0.3 2>/dev/null) \
            $(shell pkg-config --cflags espeak-ng 2>/dev/null)

LDFLAGS  := -pie -Wl,-z,relro,-z,now \
            $(WHISPER_LIBS) \
            $(shell pkg-config --libs libpipewire-0.3 2>/dev/null) \
            $(shell pkg-config --libs espeak-ng 2>/dev/null || echo -lespeak-ng) \
            -ldl \
            -lm -lstdc++ -pthread
            # piper: dlopen()'d at runtime (GPL3 — see PROJECT-GUIDELINES §6.4)
            # winx-tts: libwinx_tts.so dlopen()'d at runtime (MPL-2.0 — ADR-0004/W6)
            # onnxruntime: bundled inside libpiper.so, not needed at link time

SRCS := daemon/src/main.cpp \
        daemon/src/pipewire_capture.cpp \
        daemon/src/whisper_engine.cpp \
        daemon/src/piper_engine.cpp \
        daemon/src/winx_tts_engine.cpp \
        daemon/src/audio_policy.cpp \
        daemon/src/espeak_fallback.cpp \
        daemon/src/ipc_socket.cpp

OBJS := $(patsubst daemon/src/%.cpp, $(BUILD)/%.o, $(SRCS))

.PHONY: all deps deps-whisper deps-piper clean install test

# ---------------------------------------------------------------------------
# Main targets
# ---------------------------------------------------------------------------
all: deps $(DAEMON)

$(BUILD):
	mkdir -p $(BUILD)

$(BUILD)/%.o: daemon/src/%.cpp | $(BUILD)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(DAEMON): $(OBJS)
	$(CXX) $(OBJS) $(LDFLAGS) -o $@

# ---------------------------------------------------------------------------
# Engine build targets (build whisper.cpp and libpiper from repos/)
# ---------------------------------------------------------------------------
deps: deps-whisper deps-piper

deps-whisper: $(WHISPER_BUILD)/src/libwhisper.a

$(WHISPER_BUILD)/src/libwhisper.a:
	mkdir -p engines/whisper.cpp
	$(CMAKE) -S $(WHISPER_SRC) -B $(WHISPER_BUILD) \
	    -G Ninja \
	    -DCMAKE_BUILD_TYPE=Release \
	    -DCMAKE_C_COMPILER=$(CC) \
	    -DCMAKE_CXX_COMPILER=$(CXX) \
	    -DBUILD_SHARED_LIBS=OFF \
	    -DWHISPER_BUILD_TESTS=OFF \
	    -DWHISPER_BUILD_EXAMPLES=OFF \
	    -DWHISPER_BUILD_SERVER=OFF \
	    -DWHISPER_FATAL_WARNINGS=OFF
	$(CMAKE) --build $(WHISPER_BUILD) --target whisper -j$(NPROC)

deps-piper: $(PIPER_BUILD)/libpiper.so

$(PIPER_BUILD)/libpiper.so:
	mkdir -p engines/piper
	$(CMAKE) -S $(PIPER_SRC) -B $(PIPER_BUILD) \
	    -G Ninja \
	    -DCMAKE_BUILD_TYPE=Release \
	    -DCMAKE_C_COMPILER=$(CC) \
	    -DCMAKE_CXX_COMPILER=$(CXX) \
	    -DCMAKE_POSITION_INDEPENDENT_CODE=ON
	$(CMAKE) --build $(PIPER_BUILD) -j$(NPROC)

# ---------------------------------------------------------------------------
# Install / test / clean
# ---------------------------------------------------------------------------
install: $(DAEMON)
	install -Dm755 $(DAEMON) $(DESTDIR)/winx/system32/winx-speechd
	install -Dm755 $(PIPER_BUILD)/libpiper.so $(DESTDIR)/winx/lib/libpiper.so
	cp -a $(PIPER_BUILD)/espeak_ng-install/share/espeak-ng-data \
	      $(DESTDIR)/winx/share/

test:
	$(MAKE) -C daemon/tests

clean:
	rm -rf $(BUILD)

clean-deps:
	rm -rf engines/whisper.cpp/build engines/piper/build

