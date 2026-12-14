"""Bounded project file metadata summary. Run with python -I -B -S."""
import argparse
import json
import os
from pathlib import PurePath
import re
import shutil
import stat
import sys
import time


def boundary(info):
    return stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400


def project_root(path):
    path = os.path.abspath(path)
    if os.name == "nt":
        if path.startswith("\\\\"):
            raise ValueError
        path = "\\\\?\\" + path
    if os.path.dirname(path) == path:
        raise ValueError
    # lstat protects only the last component. Check each prefix before descending.
    root = PurePath(path)
    prefix = PurePath(root.anchor)
    for name in root.parts[1:]:
        prefix /= name
        info = os.lstat(str(prefix))
        if boundary(info) or not stat.S_ISDIR(info.st_mode):
            raise ValueError
    return path


def mount_points():
    # Device numbers alone miss Linux bind mounts on the same filesystem.
    if not sys.platform.startswith("linux"):
        return set()
    with open("/proc/self/mountinfo", "rb") as records:
        return {os.fsdecode(re.sub(rb"\\([0-7]{3})", lambda m: bytes([int(m[1], 8)]),
                                   line.split()[4])) for line in records}


def measure(root, limit):
    root = project_root(root)
    mounts = mount_points()
    device = os.lstat(root).st_dev
    try:
        free = shutil.disk_usage(root).free
    except OSError:
        free = None
    direct = {}
    seen = set()
    allocated = 0 if os.name != "nt" else None
    errors = skipped = duplicates = entries = 0
    unfinished = set()

    def mark(directory):
        # Only known directory names may appear here, never an unreadable file.
        unfinished.add(directory[len(root) + 1:].partition(os.sep)[0])

    pending = [root]
    deadline = time.monotonic() + 30
    truncated = False
    while pending and not truncated:
        if entries >= limit or time.monotonic() >= deadline:
            truncated = True
            break
        path = pending.pop()
        try:
            with os.scandir(path) as items:
                for item in items:
                    if entries >= limit or time.monotonic() >= deadline:
                        mark(path)
                        truncated = True
                        break
                    entries += 1
                    try:
                        if item.path in mounts:
                            skipped += 1
                            continue
                        info = item.stat(follow_symlinks=False)
                        if boundary(info):
                            skipped += 1
                            continue
                        if os.name == "nt":
                            info = os.lstat(item.path)  # DirEntry may omit file ID and link count
                        if info.st_dev != device or boundary(info):
                            skipped += 1
                        elif stat.S_ISDIR(info.st_mode):
                            pending.append(item.path)
                        elif stat.S_ISREG(info.st_mode):
                            if info.st_nlink > 1:
                                if not info.st_ino:
                                    mark(path)
                                    errors += 1
                                    continue
                                if info.st_ino in seen:
                                    duplicates += 1
                                    continue
                                seen.add(info.st_ino)
                            direct[path] = direct.get(path, 0) + info.st_size
                            if allocated is not None:
                                blocks = getattr(info, "st_blocks", None)
                                allocated = None if blocks is None else allocated + blocks * 512
                        else:
                            skipped += 1
                    except OSError:
                        mark(path)
                        errors += 1
        except OSError:
            mark(path)
            errors += 1
    for directory in pending:
        mark(directory)
    gaps = {}
    if unfinished:
        gaps['root_incomplete'] = '' in unfinished
        unfinished.discard('')
        gaps['unfinished_dirs'] = sorted(unfinished)[:8]
        gaps['more_unfinished_dirs'] = max(0, len(unfinished) - 8)
    unknown = not direct and (errors or skipped or truncated)
    top = {}
    for directory, size in direct.items():
        group = os.path.relpath(directory, root).split(os.sep, 1)[0]
        top[group] = top.get(group, 0) + size
    largest = sorted(direct, key=direct.get, reverse=True)[:8]
    return dict(logical_bytes=None if unknown else sum(direct.values()),
                allocated_file_bytes=None if unknown else allocated, free_bytes=free,
                top_level_logical_bytes={k: top[k] for k in sorted(top, key=top.get, reverse=True)[:8]},
                largest_direct_logical_bytes={os.path.relpath(p, root): direct[p] for p in largest},
                entries=entries, errors=errors, excluded=skipped, truncated=truncated,
                duplicate_links=duplicates, partial=bool(errors or skipped or truncated), **gaps)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root")
    parser.add_argument("--limit", type=int, default=300000)
    args = parser.parse_args()
    try:
        print(json.dumps(measure(args.root, args.limit)))
    except (OSError, ValueError):
        sys.exit("Project root unavailable or unsafe. No estimate.")
