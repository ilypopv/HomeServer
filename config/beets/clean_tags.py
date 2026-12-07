#!/usr/bin/env python3
"""Clean HTML entities, [Explicit]/[Clean], and Hi-Res suffixes from audio tags."""

import argparse
import html
import os
import re

from mediafile import MediaFile

AUDIO_EXTS = (".flac", ".mp3", ".m4a", ".ogg", ".opus")
TEXT_FIELDS = (
    "title",
    "album",
    "artist",
    "albumartist",
    "composer",
    "genre",
    "comments",
    "grouping",
    "label",
)
LIST_FIELDS = ("artists", "albumartists", "genres")
NOISE_RE = re.compile(
    r'\s*(?:\[(?:Explicit|Clean|\d+\s*-?\s*Bit[^]]*)\]|\((?:Explicit|Clean|\d+\s*-?\s*Bit[^)]*|track\s+"[^"]+"\s+removed)\))',
    re.IGNORECASE,
)


def clean_str(value: str, strip_noise: bool = False) -> str:
    cleaned = html.unescape(html.unescape(value)).replace("\xa0", " ")
    if strip_noise:
        cleaned = NOISE_RE.sub("", cleaned)
    return re.sub(r"\s{2,}", " ", cleaned).strip()


def process_library(root: str, apply: bool) -> None:
    changed_files = 0
    for dp, _, fns in os.walk(root):
        for fn in sorted(fns):
            if not fn.lower().endswith(AUDIO_EXTS):
                continue
            path = os.path.join(dp, fn)
            mf = MediaFile(path)
            dirty = False

            for field in TEXT_FIELDS:
                val = getattr(mf, field, None)
                if isinstance(val, str):
                    new_val = clean_str(val, strip_noise=field in ("title", "album"))
                    if new_val != val:
                        print(
                            f"{'[APPLY]' if apply else '[DRY]'} {fn} [{field}]: {val!r} -> {new_val!r}"
                        )
                        if apply:
                            setattr(mf, field, new_val)
                        dirty = True

            for field in LIST_FIELDS:
                val = getattr(mf, field, None)
                if isinstance(val, list):
                    new_val = [clean_str(item) for item in val if isinstance(item, str)]
                    if new_val != val:
                        print(
                            f"{'[APPLY]' if apply else '[DRY]'} {fn} [{field}]: {val!r} -> {new_val!r}"
                        )
                        if apply:
                            setattr(mf, field, new_val)
                        dirty = True

            disambig = getattr(mf, "albumdisambig", None)
            if isinstance(disambig, str) and disambig.strip():
                print(
                    f"{'[APPLY]' if apply else '[DRY]'} {fn} [albumdisambig]: {disambig!r} -> None"
                )
                if apply:
                    mf.albumdisambig = None
                dirty = True

            if dirty:
                changed_files += 1
                if apply:
                    mf.save()

    print(f"Done. Files {'updated' if apply else 'to update'}: {changed_files}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Clean HTML entities and tag noise in Music library."
    )
    parser.add_argument("--root", default="/Volumes/SAMSUNG_SSD/HomeServer/data/Music")
    parser.add_argument(
        "--apply", action="store_true", help="Write changes to audio files"
    )
    args = parser.parse_args()
    process_library(args.root, args.apply)


if __name__ == "__main__":
    main()
