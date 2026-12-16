"""Verify bundled assets, including older Windows checkouts with CRLF text."""
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
for line in (ROOT / 'assets.sha256').read_text(encoding='utf-8').splitlines():
    digest, path = line.split(maxsplit=1)
    asset = ROOT / path
    if not asset.is_file():
        raise SystemExit(f'Missing asset: {path}')
    data = asset.read_bytes()
    if hashlib.sha256(data).hexdigest() == digest:
        continue
    # Git pull may retain CRLF copies of unchanged text from an earlier clone.
    if asset.suffix in {'.txt', '.js', '.mjs'}:
        if hashlib.sha256(data.replace(b'\r\n', b'\n')).hexdigest() == digest:
            continue
    raise SystemExit(f'Asset checksum mismatch: {path}')
