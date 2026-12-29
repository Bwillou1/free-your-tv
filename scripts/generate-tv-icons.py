#!/usr/bin/env python3
"""Generate minimal OLED-branded PNG icons for webOS, Tizen, Android TV, and Roku.

Uses only the Python standard library (zlib + struct) so it runs on any CI runner
without installing Pillow or ImageMagick.
"""
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parent.parent

# Palette: OLED charcoal background, crisp white frame, signal emerald dot.
BG = (9, 9, 11, 255)
FG = (244, 244, 245, 255)
ACCENT = (34, 197, 94, 255)


def make_png(width: int, height: int) -> bytes:
    pad_x = max(4, width // 5)
    pad_y = max(4, height // 5)
    stroke = max(2, min(width, height) // 14)
    dot_r = max(2, min(width, height) // 12)
    dot_cx = width // 2
    dot_cy = height // 2

    rows = []
    for y in range(height):
        row = bytearray([0])  # filter type 0 (None)
        in_y = pad_y <= y < height - pad_y
        on_y_border = in_y and (y < pad_y + stroke or y >= height - pad_y - stroke)
        for x in range(width):
            in_x = pad_x <= x < width - pad_x
            on_x_border = in_x and (x < pad_x + stroke or x >= width - pad_x - stroke)
            dx = x - dot_cx
            dy = y - dot_cy
            if dx * dx + dy * dy <= dot_r * dot_r:
                row.extend(ACCENT)
            elif on_y_border or on_x_border:
                row.extend(FG)
            else:
                row.extend(BG)
        rows.append(bytes(row))

    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")


def write_icon(rel_path: str, width: int, height: int) -> None:
    target = ROOT / rel_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(make_png(width, height))
    print(f"Generated {rel_path} ({width}x{height})")


def main() -> None:
    # LG webOS
    write_icon("packaging/webos/icon.png", 80, 80)
    write_icon("packaging/webos/largeIcon.png", 130, 130)

    # Samsung Tizen
    write_icon("packaging/tizen/icon.png", 117, 117)

    # Android TV / Fire TV
    write_icon("packaging/android-tv/app/src/main/res/drawable/tv_banner.png", 320, 180)
    write_icon("packaging/android-tv/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png", 192, 192)

    # Roku OS
    write_icon("packaging/roku/images/mm_icon_focus_hd.png", 290, 218)
    write_icon("packaging/roku/images/mm_icon_focus_fhd.png", 540, 405)
    write_icon("packaging/roku/images/splash_screen_hd.png", 1280, 720)
    write_icon("packaging/roku/images/splash_screen_fhd.png", 1920, 1080)


if __name__ == "__main__":
    main()
