"""Build the offline Windows review kit from this Godot checkout and pinned public runtimes."""
import argparse
import hashlib
import shutil
import subprocess
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GODOT = "Godot_v4.7.2-stable_win64.exe"
NODE = "node-v24.19.0-win-x64"
GODOT_RELEASE = "https://github.com/godotengine/godot-builds/releases/download/4.7.2-stable/"
GODOT_SOURCE = "https://raw.githubusercontent.com/godotengine/godot/4.7.2-stable/"
NODE_RELEASE = "https://nodejs.org/dist/v24.19.0/"

def download(cache, name, url):
    file = cache / name
    if not file.is_file():
        with urllib.request.urlopen(url, timeout=120) as response, file.with_suffix(".part").open("wb") as out:
            shutil.copyfileobj(response, out)
        file.with_suffix(".part").replace(file)
    return file

def checked_archive(cache, name, url, checksum_name, algorithm):
    source = download(cache, name, url + name)
    checksum = download(cache, name + ".checksums", url + checksum_name)
    with source.open("rb") as data:
        digest = hashlib.file_digest(data, algorithm).hexdigest()
    for line in checksum.read_text().splitlines():
        fields = line.split()
        if len(fields) == 2 and fields[1].lstrip("./*") == name and fields[0].lower() == digest:
            return zipfile.ZipFile(source)
    raise ValueError(f"Upstream checksum does not match {name}")

def main():
    parser = argparse.ArgumentParser(__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--cache", type=Path, default=Path.home()/".cache"/"regz-runtimes")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["node","tools/build-godot.mjs"],cwd=ROOT,check=True)
    commit = subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip()
    paths = subprocess.check_output(["git","ls-files","-z","src","godot","tools/godot-flight.mjs","tools/godot-models.mjs","tools/forge-textures.mjs","tools/check-godot-hangar.gd","tools/check-combat-view.gd","tools/record-weapon-feedback.gd","assets/forge/ASSET-LICENSE.md","assets/forge/CC0-1.0.txt","assets/forge/SOURCES.md","assets/fleet/SOURCES.md","assets/audio/SOURCES.md","assets/gull-refit/SOURCES.md","assets/gull-weapons/SOURCES.md","package.json"],cwd=ROOT)
    with checked_archive(args.cache,GODOT+".zip",GODOT_RELEASE,"SHA512-SUMS.txt","sha512") as engine, checked_archive(args.cache,NODE+".zip",NODE_RELEASE,"SHASUMS256.txt","sha256") as node, zipfile.ZipFile(args.output,"w",zipfile.ZIP_DEFLATED,compresslevel=5) as kit:
        for name in paths.decode().strip("\x00").split("\x00"):
            kit.write(ROOT/name, name)
        for file in sorted((ROOT/"godot/generated").rglob("*")):
            if file.is_file() and file.suffix.lower() in {".glb",".ogg",".jpg",".png",".json"}:
                kit.write(file,file.relative_to(ROOT).as_posix())
        for file in sorted((ROOT/"node_modules/three").rglob("*")):
            if file.is_file():
                kit.write(file,file.relative_to(ROOT).as_posix())
        kit.writestr("runtime/godot.exe",engine.read(GODOT))
        kit.writestr("runtime/node.exe",node.read(NODE+"/node.exe"))
        kit.writestr("runtime/node-LICENSE.txt",node.read(NODE+"/LICENSE"))
        for name in ["LICENSE.txt","COPYRIGHT.txt","AUTHORS.md"]:
            kit.write(download(args.cache,"godot-"+name,GODOT_SOURCE+name),"runtime/godot-"+name)
        kit.write(ROOT/"tools/playkit.cmd","Play.cmd")
        kit.write(ROOT/"godot/PLAYKIT.md","START-HERE.md")
        kit.writestr("REVISION.txt", commit+"\n")
    print(args.output, args.output.stat().st_size, commit)

if __name__=="__main__":
    main()
