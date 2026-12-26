#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir "$1"
cp .nojekyll LICENSE engine.mjs data.json report.mjs app.mjs plot.mjs site.css index.html "$1/"
