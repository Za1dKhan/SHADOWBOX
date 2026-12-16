import hashlib
from pathlib import Path
for line in Path('assets.sha256').read_text().splitlines():
    digest, path = line.split(maxsplit=1)
    if hashlib.sha256(Path(path).read_bytes()).hexdigest() != digest:
        raise SystemExit('Damaged asset. Extract again. ' + path)
