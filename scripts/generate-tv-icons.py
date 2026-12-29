#!/usr/bin/env python3
"""Generate OLED-branded PNG icons, rounded glass panels, and smooth gradients
for webOS, Tizen, Android TV, and Roku.

Uses only the Python standard library (zlib + struct + math) so it runs on any
CI runner without installing Pillow or ImageMagick.
"""
from pathlib import Path
import math
import struct
import zlib

ROOT = Path(__file__).resolve().parent.parent

BG = (9, 9, 11, 255)
FG = (244, 244, 245, 255)
ACCENT = (34, 197, 94, 255)


def write_png_rgba(path: Path, width: int, height: int, row_fn) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw_rows = [row_fn(y, width, height) for y in range(height)]
    raw = b"".join(raw_rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")
    path.write_bytes(data)
    print(f"Generated {path.relative_to(ROOT)} ({width}x{height})")


def make_logo_icon(width: int, height: int, path: Path) -> None:
    pad_x = max(4, width // 5)
    pad_y = max(4, height // 5)
    stroke = max(2, min(width, height) // 14)
    dot_r = max(2, min(width, height) // 12)
    cx, cy = width // 2, height // 2

    def row_fn(y: int, w: int, h: int) -> bytes:
        row = bytearray([0])
        in_y = pad_y <= y < h - pad_y
        on_y = in_y and (y < pad_y + stroke or y >= h - pad_y - stroke)
        for x in range(w):
            in_x = pad_x <= x < w - pad_x
            on_x = in_x and (x < pad_x + stroke or x >= w - pad_x - stroke)
            dx, dy = x - cx, y - cy
            if dx * dx + dy * dy <= dot_r * dot_r:
                row.extend(ACCENT)
            elif on_y or on_x:
                row.extend(FG)
            else:
                row.extend(BG)
        return bytes(row)

    write_png_rgba(path, width, height, row_fn)


def make_vertical_gradient(path: Path, width: int, height: int, top_alpha: int, bottom_alpha: int) -> None:
    # Smooth ease-in-out vertical gradient in pure OLED #09090b.
    def row_fn(y: int, w: int, h: int) -> bytes:
        t = y / max(1, h - 1)
        eased = t * t * (3 - 2 * t)
        a = int(round(top_alpha + (bottom_alpha - top_alpha) * eased))
        pixel = bytes((9, 9, 11, a))
        return b"\x00" + pixel * w

    write_png_rgba(path, width, height, row_fn)


def make_rounded_panel(
    path: Path,
    width: int,
    height: int,
    radius: int,
    fill: tuple[int, int, int, int],
    border: tuple[int, int, int, int],
    border_width: int = 1,
    top_highlight_alpha: int = 0,
) -> None:
    r = float(radius)

    def row_fn(y: int, w: int, h: int) -> bytes:
        row = bytearray([0])
        for x in range(w):
            dx = 0.0
            dy = 0.0
            if x < r:
                dx = r - x - 0.5
            elif x >= w - r:
                dx = x - (w - r) + 0.5
            if y < r:
                dy = r - y - 0.5
            elif y >= h - r:
                dy = y - (h - r) + 0.5
            dist = math.hypot(dx, dy)
            if dist > r + 0.5:
                row.extend((0, 0, 0, 0))
                continue
            cov = 1.0 if dist <= r - 0.5 else max(0.0, min(1.0, r + 0.5 - dist))
            is_border = dist >= r - border_width or x < border_width or x >= w - border_width or y < border_width or y >= h - border_width
            if is_border:
                cr, cg, cb, ca = border
                if top_highlight_alpha > 0 and y <= border_width + 1:
                    ca = max(ca, top_highlight_alpha)
                row.extend((cr, cg, cb, int(ca * cov)))
            else:
                cr, cg, cb, ca = fill
                row.extend((cr, cg, cb, int(ca * cov)))
        return bytes(row)

    write_png_rgba(path, width, height, row_fn)


def make_gear_button(path: Path, size: int, focused: bool) -> None:
    c = size / 2.0
    outer_r = size * 0.46

    def row_fn(y: int, w: int, h: int) -> bytes:
        row = bytearray([0])
        for x in range(w):
            dx = x + 0.5 - c
            dy = y + 0.5 - c
            dist = math.hypot(dx, dy)
            if dist > outer_r + 1.0:
                row.extend((0, 0, 0, 0))
                continue
            cov = 1.0 if dist <= outer_r - 0.5 else max(0.0, min(1.0, outer_r + 0.5 - dist))

            # Gear glyph geometry
            angle = math.atan2(dy, dx)
            teeth = 0.5 + 0.5 * math.cos(angle * 8.0)
            gear_outer = size * (0.20 + 0.045 * (1.0 if teeth > 0.55 else 0.0))
            in_gear_ring = size * 0.115 <= dist <= gear_outer
            in_border = dist >= outer_r - 1.5

            if focused:
                bg = (255, 255, 255, int(245 * cov))
                fg = (9, 9, 11, int(255 * cov))
                row.extend(fg if in_gear_ring else bg)
            else:
                if in_gear_ring:
                    row.extend((244, 244, 245, int(255 * cov)))
                elif in_border:
                    row.extend((255, 255, 255, int(72 * cov)))
                else:
                    row.extend((9, 9, 11, int(175 * cov)))
        return bytes(row)

    write_png_rgba(path, size, size, row_fn)


def main() -> None:
    # LG webOS
    make_logo_icon(80, 80, ROOT / "packaging/webos/icon.png")
    make_logo_icon(130, 130, ROOT / "packaging/webos/largeIcon.png")

    # Samsung Tizen
    make_logo_icon(117, 117, ROOT / "packaging/tizen/icon.png")

    # Android TV / Fire TV
    make_logo_icon(320, 180, ROOT / "packaging/android-tv/app/src/main/res/drawable/tv_banner.png")
    make_logo_icon(192, 192, ROOT / "packaging/android-tv/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png")

    # Roku OS store / splash icons
    roku_img = ROOT / "packaging/roku/images"
    make_logo_icon(290, 218, roku_img / "mm_icon_focus_hd.png")
    make_logo_icon(540, 405, roku_img / "mm_icon_focus_fhd.png")
    make_logo_icon(1280, 720, roku_img / "splash_screen_hd.png")
    make_logo_icon(1920, 1080, roku_img / "splash_screen_fhd.png")

    # Roku OS liquid-glass rounded UI assets & smooth alpha gradients
    make_vertical_gradient(roku_img / "scrim_top.png", 64, 220, 150, 0)
    make_vertical_gradient(roku_img / "scrim_bottom.png", 64, 520, 0, 225)
    make_rounded_panel(
        roku_img / "dock_glass.png", 1656, 212, 22,
        fill=(9, 9, 11, 194), border=(255, 255, 255, 36), border_width=1, top_highlight_alpha=72
    )
    make_rounded_panel(
        roku_img / "guide_strip.png", 1656, 74, 18,
        fill=(9, 9, 11, 186), border=(255, 255, 255, 36), border_width=1, top_highlight_alpha=64
    )
    make_rounded_panel(
        roku_img / "pill_btn.png", 232, 46, 23,
        fill=(255, 255, 255, 22), border=(255, 255, 255, 76), border_width=1
    )
    make_rounded_panel(
        roku_img / "pill_btn_focus.png", 232, 46, 23,
        fill=(255, 255, 255, 245), border=(255, 255, 255, 255), border_width=2
    )
    make_rounded_panel(
        roku_img / "card_bg.png", 308, 173, 12,
        fill=(17, 17, 19, 246), border=(255, 255, 255, 24), border_width=1
    )
    make_rounded_panel(
        roku_img / "card_focus.png", 308, 173, 12,
        fill=(24, 24, 27, 255), border=(255, 255, 255, 255), border_width=3
    )
    make_gear_button(roku_img / "gear_btn.png", 60, focused=False)
    make_gear_button(roku_img / "gear_focus.png", 60, focused=True)


if __name__ == "__main__":
    main()
