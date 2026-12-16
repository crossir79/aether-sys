# -*- coding: utf-8 -*-
"""Build the single-file game: inject the word bank and embedded font into template.html.

Outputs:
  index.html  - responsive single entry (desktop layout + mobile layout via media query)
  mobile.html - tiny redirect kept for old links
"""
import base64
import json
import pathlib

src_dir = pathlib.Path(__file__).resolve().parent
root = src_dir.parent

words_path = src_dir / "words_src.txt"
font_path = src_dir / "stm.woff2"
template_path = src_dir / "template.html"
out_path = root / "index.html"

# words_src.txt = clean list of common English words (4-12 letters, one per line)
raw = words_path.read_text(encoding="utf-8", errors="ignore").split()
bank = {}
seen = set()
for w in raw:
    if not (w.isascii() and w.isalpha()):
        continue
    w = w.upper()
    if 4 <= len(w) <= 12 and w not in seen:
        seen.add(w)
        bank.setdefault(str(len(w)), []).append(w)

bank = {k: " ".join(v) for k, v in sorted(bank.items(), key=lambda kv: int(kv[0]))}
font_b64 = base64.b64encode(font_path.read_bytes()).decode("ascii")

tpl = template_path.read_text(encoding="utf-8")
out = tpl.replace("__WORDS_JSON__", json.dumps(bank, separators=(",", ":")))
out = out.replace("__FONT_B64__", font_b64)
out_path.write_text(out, encoding="utf-8")
print(out_path.name, "written:", out_path, len(out.encode("utf-8")), "bytes")
print("word counts:", {k: len(v.split(" ")) for k, v in bank.items()})

# legacy entry: mobile.html is a self-contained copy, NOT a redirect.
# WeChat / file managers may open local files through content:// URIs where a
# relative redirect to index.html cannot be resolved ("无法访问").
(root / "mobile.html").write_text(out, encoding="utf-8")
print("mobile.html  written: standalone copy of index.html")
