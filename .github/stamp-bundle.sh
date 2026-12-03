#!/bin/sh
# Mark the copy packed into the APK. The live Pages document does not have this marker.
set -eu
file="${1:-dist/index.html}"
test -f "$file"
python3 - "$file" << 'PY'
import pathlib, sys
path = pathlib.Path(sys.argv[1])
text = path.read_text(encoding="utf-8")
marker = "<!-- cz-bundle-only -->"
if marker not in text:
    text = text.replace("<head>", "<head>" + marker, 1)
    path.write_text(text, encoding="utf-8")
if marker not in path.read_text(encoding="utf-8"):
    raise SystemExit("could not stamp the bundled page")
PY
