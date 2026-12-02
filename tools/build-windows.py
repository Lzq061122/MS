"""Build the portable Windows x64 game from the offline game pages."""
import hashlib
import filecmp
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'Windows版'
CACHE = Path(os.environ['LOCALAPPDATA']) / 'ms-flight-build'
VERSION = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']
RUNTIME = 'electron-v44.9.1-win32-x64.zip'
RUNTIME_HASH = '41bd7900bd42d0f49110a81617876137041fbbf473466920248ddb076349ef91'
RCEDIT_HASH = '3e7801db1a5edbec91b49a24a094aad776cb4515488ea5a4ca2289c400eade2a'
GAME_ID = 'regz-gull-flight'


def include_manuals(game):
    # Keep relative links in the existing handbooks usable after extraction.
    manuals = ['桌面版需求验收.md', '空域飞行指南.md', '武装手册.md', '敌机设计.md', '机体设定.md',
               '机体验收.md', '美术参考.md', '战斗系统设计.md']
    for name in manuals:
        original = ROOT / name
        shutil.copyfile(original, game / name)
        for target in re.findall(r'\]\(([^)]+)\)', original.read_text(encoding='utf-8-sig')):
            if '://' in target or target.startswith('#'):
                continue
            relative = target.split('#', 1)[0].split('?', 1)[0]
            source = (ROOT / relative).resolve()
            if not source.is_relative_to(ROOT) or not source.is_file():
                raise FileNotFoundError(f'{name}: {relative}')
            dest = game / relative
            if not dest.exists():
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, dest)


def pinned_tool(name, url, checksum, candidates=()):
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / name
    for candidate in (*candidates, target):
        if candidate.is_file():
            with candidate.open('rb') as f:
                if hashlib.file_digest(f, 'sha256').hexdigest() == checksum:
                    return candidate
    with tempfile.NamedTemporaryFile(dir=CACHE, delete=False) as tmp:
        pending = Path(tmp.name)
    try:
        urllib.request.urlretrieve(url, pending)
        with pending.open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != checksum:
                raise ValueError(f'Checksum mismatch: {name}')
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)
    return target


def assemble(stage):
    local = CACHE.parent / 'electron' / 'Cache'
    runtime = pinned_tool(RUNTIME, 'https://github.com/electron/electron/releases/download/v44.9.1/' + RUNTIME,
                          RUNTIME_HASH, local.rglob(RUNTIME))
    rcedit = pinned_tool('rcedit-2.0.0-x64.exe',
                         'https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe', RCEDIT_HASH)
    with zipfile.ZipFile(runtime) as z:
        z.extractall(stage, [f for f in z.namelist() if f != 'resources/default_app.asar'])
    exe = stage / '砾鸥.exe'
    (stage / 'electron.exe').rename(exe)
    app = stage / 'resources' / 'app'
    app.mkdir(parents=True)
    for file in ('main.cjs', 'gull.ico'):
        shutil.copyfile(ROOT / 'desktop' / file, app / file)
    (app / 'package.json').write_text(json.dumps({
        'name': GAME_ID, 'productName': '砾鸥', 'version': VERSION, 'main': 'main.cjs'
    }, ensure_ascii=False), encoding='utf-8')
    game = app / 'game'
    game.mkdir()
    for file in ('index.html', '机体展台.html', '敌机识别册.html', '近接交会.html'):
        shutil.copyfile(ROOT / file, game / file)
    for folder in ('assets', '设定图'):
        shutil.copytree(ROOT / folder, game / folder)
    include_manuals(game)
    shutil.copyfile(ROOT / 'desktop' / '使用说明.txt', stage / '使用说明.txt')
    subprocess.run([rcedit, exe, '--set-icon', app / 'gull.ico',
                    '--set-version-string', 'FileDescription', '砾鸥 · MS 驾驶模拟器',
                    '--set-version-string', 'ProductName', '砾鸥',
                    '--set-version-string', 'CompanyName', 'Regz',
                    '--set-version-string', 'OriginalFilename', '砾鸥.exe',
                    '--set-file-version', VERSION, '--set-product-version', VERSION], check=True)


def publish(stage):
    if not OUT.exists():
        stage.rename(OUT)
    else:
        manifest = OUT / 'resources' / 'app' / 'package.json'
        if not manifest.is_file() or json.loads(manifest.read_text(encoding='utf-8')).get('name') != GAME_ID:
            raise RuntimeError(f'已有其他目录占用 {OUT}')
        # Restore the prior build if a running process has an output file locked.
        # Files added by the player stay in place.
        backup = stage.parent / 'previous'
        changed = []
        try:
            for new_file in sorted(stage.rglob('*')):
                if not new_file.is_file():
                    continue
                relative = new_file.relative_to(stage)
                dest = OUT / relative
                if dest.is_file() and filecmp.cmp(new_file, dest, shallow=False):
                    continue
                saved = None
                if dest.exists():
                    saved = backup / relative
                    saved.parent.mkdir(parents=True, exist_ok=True)
                    dest.replace(saved)
                changed.append((dest, saved))
                dest.parent.mkdir(parents=True, exist_ok=True)
                new_file.replace(dest)
        except OSError:
            for dest, saved in reversed(changed):
                if saved:
                    saved.replace(dest)
                else:
                    dest.unlink(missing_ok=True)
            raise
    print(OUT / '砾鸥.exe', flush=True)


def main():
    if sys.platform != 'win32':
        raise SystemExit('需要在 64 位 Windows 上打包。')
    with tempfile.TemporaryDirectory(prefix='.ms-build-', dir=ROOT) as temp:
        stage = Path(temp) / 'Windows版'
        assemble(stage)
        files = [f.relative_to(stage) for f in stage.rglob('*') if f.is_file()]
        archive = Path(temp) / '砾鸥-Windows-x64.zip'
        with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=5) as z:
            for name in sorted(files):
                z.write(stage / name, (Path('Windows版') / name).as_posix())
        with zipfile.ZipFile(archive) as z:
            if z.testzip() is not None:
                raise ValueError('压缩包校验失败')
        publish(stage)
        archive.replace(ROOT / archive.name)
        print(ROOT / archive.name, flush=True)


if __name__ == '__main__':
    main()
