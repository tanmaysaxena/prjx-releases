# Puts every licence file found inside the given source archives (and archives inside them) into one zip.
#   python -I scripts/vlx-licences.py <out.zip> <archive or folder>...
import io, os, re, sys, tarfile, zipfile

WANTED = re.compile(r'^(licen[cs]e|copying|notice|copyright)([._-].*)?$', re.I)
CODE = re.compile(r'\.(c|h|cc|cpp|py|rs|js|sh|cmake|m4|in)$', re.I)
ARCHIVE = re.compile(r'\.(tar|tar\.gz|tgz|tar\.xz|tar\.bz2)$', re.I)
out = zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED)
seen = set()

def keep(name, data):
    name = re.sub(r'(^|/)(\./|\.\./)+', r'\1', name).lstrip('/')
    if name not in seen:
        seen.add(name)
        out.writestr(name, data)

def walk(stream, label):
    with tarfile.open(fileobj=stream, mode='r|*') as tar:
        for m in tar:
            if not m.isfile():
                continue
            base = os.path.basename(m.name)
            if ARCHIVE.search(base):
                walk(io.BytesIO(tar.extractfile(m).read()), f'{label}/{base}')
            elif WANTED.match(base) and not CODE.search(base) and m.size < 1_000_000:
                keep(f'{label}/{m.name}', tar.extractfile(m).read())

for path in sys.argv[2:]:
    if os.path.isdir(path):
        for folder, _, files in os.walk(path):
            for f in files:
                if WANTED.match(f) and not CODE.search(f):
                    full = os.path.join(folder, f)
                    if os.path.isfile(full):
                        keep(os.path.relpath(full, os.path.dirname(path)).replace(os.sep, '/'), open(full, 'rb').read())
    else:
        with open(path, 'rb') as f:
            walk(f, os.path.basename(path))
print(len(seen), 'licence files')
if not seen:
    sys.exit('no licence file found')
