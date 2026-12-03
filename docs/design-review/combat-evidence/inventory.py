"""Rebuild inputs against a fixed review commit from the locally runnable worktree."""
from pathlib import Path
import argparse, subprocess, re, hashlib, json
P=Path(__file__).resolve().parent
ROOT=P.parents[2]
parser=argparse.ArgumentParser()
parser.add_argument('--engine',required=True,type=Path)
parser.add_argument('--ref',default='fb27f706b759a3f9bedd5a3890f96ee12632a347')
args=parser.parse_args()
def git(*args):
    return subprocess.check_output(['git',*args],cwd=ROOT)
def sha(blob):return hashlib.sha256(blob).hexdigest()
def rel(path):return path.relative_to(ROOT).as_posix()
manifest={}
def add(path,group):
    if path.is_file():manifest.setdefault(rel(path),group)
def visit(path):
    path=path.resolve()
    if rel(path) in manifest:return
    add(path,'worker-module')
    for match in re.finditer(r"(?:from\s*|import\s*\()\s*['\"](\.[^'\"]+)['\"]",path.read_text('utf-8')):
        dependency=(path.parent/match[1]).resolve()
        if dependency.suffix in ('.js','.mjs'):visit(dependency)
        else:add(dependency,'module-data')
visit(ROOT/'tools/godot-flight.mjs')
for name in ['package.json','package-lock.json']:add(ROOT/name,'dependency-lock')
for path in (ROOT/'godot').glob('*'):
    if path.suffix in {'.gd','.tscn','.godot','.gdshader','.uid'}:add(path,'engine-entry')
for path in (ROOT/'godot/generated').rglob('*'):
    if path.suffix in {'.json','.png','.glb','.ogg','.import'}:
        add(path,'import-recipe' if path.suffix=='.import' else 'source-asset')
        if path.suffix=='.import':
            for dest in re.findall(r'"res://(\.godot/imported/[^"]+)"',path.read_text('utf8')):
                add(ROOT/'godot'/dest,'local-engine-cache')
for name in ['build/three.module.js','build/three.core.js','package.json','examples/jsm/exporters/GLTFExporter.js','examples/jsm/utils/BufferGeometryUtils.js']:
    add(ROOT/'node_modules/three'/name,'installed-dependency')
for name in json.loads((P/'loaded-modules.json').read_text('utf8')):
    add(ROOT/name,'installed-dependency' if name.startswith('node_modules/') else 'worker-module')
trees={}
for line in git('ls-tree','-r','-z',args.ref).split(b'\0'):
    if line:
        head,name=line.split(b'\t',1)
        trees[name.decode('utf8')]=head.split()[-1].decode()
rows=[]
for name,group in sorted(manifest.items()):
    data=(ROOT/name).read_bytes()
    found=[]
    for loc in [name,'docs/design-review/references/'+name]:
        if loc not in trees:continue
        remote=git('cat-file','blob',trees[loc])
        same='byte-equal' if remote==data else 'same-text-LF' if b'\0' not in data and data.replace(b'\r\n',b'\n')==remote.replace(b'\r\n',b'\n') else 'different'
        found.append({'path':loc,'match':same,'blob':trees[loc]})
    rows.append({'path':name,'role':group,'bytes':len(data),'sha256':sha(data),'remote':found})
node=Path(subprocess.check_output(['node','-p','process.execPath'],text=True).strip())
versions={'reviewCommit':args.ref,'engine':subprocess.check_output([str(args.engine.resolve()),'--version'],text=True).strip(),'engine_sha256':sha(args.engine.read_bytes()),'node':subprocess.check_output(['node','--version'],text=True).strip(),'node_sha256':sha(node.read_bytes()),'three':json.loads((ROOT/'node_modules/three/package.json').read_text())['version']}
prior=[line.split(maxsplit=1) for line in (P.parent/'evidence/build-inputs.sha256').read_text('utf8').splitlines() if line.strip()]
versions['priorMatching']=sum((ROOT/name).is_file() and sha((ROOT/name).read_bytes())==digest for digest,name in prior)
versions['priorTotal']=len(prior)
(P/'runtime-inputs.json').write_text(json.dumps({'versions':versions,'files':rows},ensure_ascii=False,indent=2)+'\n','utf8')
