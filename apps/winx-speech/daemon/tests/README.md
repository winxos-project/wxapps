# winx-speech daemon tests

Unit and integration tests for winx-speechd.

Run with:

```bash
make test
# or individually:
clang++-18 -std=c++20 -I../src tests/test_ipc_socket.cpp -o build/test_ipc && ./build/test_ipc
# pure unit test (no daemon / socket / audio):
c++ -std=c++20 -I../src tests/test_json_mini.cpp -o build/test_json_mini && ./build/test_json_mini
```

Tests are in `*.cpp` files using a minimal test harness (no external deps).

| Test file              | What it tests                          |
| ---------------------- | -------------------------------------- |
| `test_json_mini.cpp`   | JSON-RPC field accessors (`json_mini.h`) — pure |
| `test_ipc_socket.cpp`  | JSON-RPC request parsing + response (integration) |
| `test_config.cpp`      | SpeechConfig env-var loading           |
