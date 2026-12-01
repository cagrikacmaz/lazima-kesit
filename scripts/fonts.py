"""Cut the web fonts down to the characters the site uses.

Archivo Variable (width and weight axes) and IBM Plex Mono come from Fontsource.
The site needs Basic Latin, Latin-1 and Turkish (Ğğ İı Şş), so each font is cut
to a Latin file plus a tiny Turkish file, both still variable where the source is.

.venv/Scripts/python -m pip install fonttools brotli
.venv/Scripts/python scripts/fonts.py
"""

from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
NM = ROOT / "node_modules"
OUT = ROOT / "src" / "assets" / "fonts"

LATIN = "U+0020-007E,U+00A0-00FF,U+0131,U+2010-2027,U+2030-203A,U+20AC,U+2122,U+2212"
TURKISH = "U+011E-011F,U+0130,U+015E-015F"

JOBS = [
    ("@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2", LATIN, "archivo-latin.woff2"),
    ("@fontsource-variable/archivo/files/archivo-latin-ext-wdth-normal.woff2", TURKISH, "archivo-tr.woff2"),
    ("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2", LATIN, "plex-mono-400-latin.woff2"),
    ("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-ext-400-normal.woff2", TURKISH, "plex-mono-400-tr.woff2"),
    ("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2", LATIN, "plex-mono-500-latin.woff2"),
    ("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-ext-500-normal.woff2", TURKISH, "plex-mono-500-tr.woff2"),
]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for src, ranges, name in JOBS:
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["*"]
        opts.name_IDs = ["*"]
        opts.notdef_outline = True
        font = subset.load_font(str(NM / src), opts)
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=subset.parse_unicodes(ranges))
        sub.subset(font)
        dst = OUT / name
        subset.save_font(font, str(dst), opts)
        before = (NM / src).stat().st_size // 1024
        print(f"{name}: {before} KB -> {dst.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
