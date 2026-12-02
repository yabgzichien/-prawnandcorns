#!/usr/bin/env python3
"""Repack a Three.js USDZ as binary USDC for Apple AR. Requires macOS USD tools."""
import argparse
import collections
import hashlib
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tempfile
import zipfile

PROPERTIES = {"points", "faceVertexCounts", "faceVertexIndices", "normals", "primvars:st", "primvars:displayColor", "extent", "xformOp:transform"}


def run(*args, cwd=None):
    subprocess.run(args, cwd=cwd, check=True)


def stage_signature(path, flattened):
    run("usdcat", "--flatten", str(path), "-o", str(flattened))
    properties = collections.defaultdict(collections.Counter)
    counts = collections.Counter()
    with flattened.open() as stream:
        for line in stream:
            line = line.strip()
            if line.startswith("def Mesh "):
                counts["mesh"] += 1
            if line.startswith("def Material "):
                counts["material"] += 1
            if " = " in line:
                left, value = line.split(" = ", 1)
                name = left.split()[-1]
                if name in PROPERTIES:
                    properties[name][hashlib.sha256(value.encode()).hexdigest()] += 1
    return counts, properties


def image_signature(archive):
    return collections.Counter(hashlib.sha256(archive.read(entry)).hexdigest()
                               for entry in archive.namelist()
                               if Path(entry).suffix.lower() in {".png", ".jpg", ".jpeg"})


def optimize(source, destination):
    source, destination = Path(source).resolve(), Path(destination).resolve()
    if source == destination or source.suffix.lower() != ".usdz" or destination.suffix.lower() != ".usdz":
        raise ValueError("Use different input and output USDZ paths")
    for tool in ("usdzip", "usdcat", "usdchecker"):
        if not shutil.which(tool):
            raise RuntimeError(f"Missing macOS tool: {tool}")
    with tempfile.TemporaryDirectory(prefix="compass-ar-pack-") as folder:
        root = Path(folder)
        with zipfile.ZipFile(source) as archive:
            entries = archive.namelist()
            if not entries or Path(entries[0]).suffix.lower() not in {".usd", ".usda", ".usdc"}:
                raise ValueError("USDZ must start with a USD root layer")
            for entry in entries:
                path = PurePosixPath(entry)
                if path.is_absolute() or ".." in path.parts or "\\" in entry:
                    raise ValueError(f"Unsafe archive path: {entry}")
            if archive.testzip() is not None:
                raise ValueError("Corrupt source archive")
            archive.extractall(root)
            before_images = image_signature(archive)
        output = root / "packed.usdz"
        run("usdzip", "--arkitAsset", entries[0], output.name, cwd=root)
        run("usdchecker", "--arkit", str(output))
        with zipfile.ZipFile(output) as archive:
            if archive.testzip() is not None or archive.read(archive.namelist()[0])[:8] != b"PXR-USDC":
                raise ValueError("Invalid binary USDZ package")
            if image_signature(archive) != before_images:
                raise ValueError("Texture payload changed during packing")
        before = stage_signature(root / entries[0], root / "before.usda")
        after = stage_signature(output, root / "after.usda")
        if before != after or not before[0]["mesh"]:
            raise ValueError("Geometry or material counts changed during packing")
        original, packed = source.stat().st_size, output.stat().st_size
        if packed >= original:
            raise ValueError("Repacking did not reduce size")
        destination.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=destination.parent, prefix=".ar-pack-", delete=False) as temp:
            staging = Path(temp.name)
        try:
            shutil.copyfile(output, staging)
            staging.chmod(source.stat().st_mode & 0o777)
            os.replace(staging, destination)
        finally:
            staging.unlink(missing_ok=True)
        print(f"Verified {before[0]['mesh']} meshes, {before[0]['material']} materials, {sum(before_images.values())} textures")
        print(f"{original:,} -> {packed:,} bytes ({100 * (1 - packed / original):.1f}% smaller)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("destination")
    args = parser.parse_args()
    optimize(args.source, args.destination)
