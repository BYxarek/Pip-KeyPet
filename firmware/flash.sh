#!/bin/bash
# flash.sh [seconds]: run in an activated ESP-IDF 6.1.1 environment on macOS.
set -e
cd "$(dirname "$0")"
idf.py build
PORT=$(ls /dev/cu.usbmodem* 2>/dev/null | head -1)
if [ -z "$PORT" ]; then
    echo "USB serial port /dev/cu.usbmodem* not found" >&2
    exit 1
fi
idf.py -p "$PORT" -b 921600 flash
python serlog.py "${1:-13}" --reset --port "$PORT"
