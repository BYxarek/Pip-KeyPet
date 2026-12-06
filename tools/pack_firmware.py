#!/usr/bin/env python3
"""Package the public ESP-IDF build for the browser panel."""
import argparse
import base64
import json
import time
from pathlib import Path
from shutil import copyfile

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("build_dir", nargs="?", type=Path, default=root / "firmware/build-release")
build = parser.parse_args().build_dir
files = json.loads((build / "flasher_args.json").read_text(encoding="utf-8"))["flash_files"]
version = json.loads((build / "project_description.json").read_text(encoding="utf-8"))["project_version"]
parts = []
size = 0
for address, path in sorted(files.items(), key=lambda entry: int(entry[0], 16)):
    data = (build / path).read_bytes()
    parts.append({"address": int(address, 16), "data": base64.b64encode(data).decode()})
    size += len(data)

info = {"version": version, "built": time.strftime("%Y-%m-%d"), "parts": parts}
output = root / "docs/firmware/firmware.js"
output.write_text(
    "/* Pip's firmware for the panel: made by tools/pack_firmware.py, do not edit */\n"
    f"window.PIP_FIRMWARE = {json.dumps(info)};\n",
    encoding="utf-8",
)
copyfile(build / "keypet.bin", output.with_name("keypet.bin"))
print(f"docs/firmware/firmware.js: {version}, {len(parts)} parts, {size // 1024} KB")
