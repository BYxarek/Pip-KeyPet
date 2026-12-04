#!/bin/bash
# Pip debug page: open http://localhost:8765 (stop it before flashing). Run with pyserial installed or ESP-IDF activated.
exec python3 "$(dirname "$0")/pipdebug.py"
