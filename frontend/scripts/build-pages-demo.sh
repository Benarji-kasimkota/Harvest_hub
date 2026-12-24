#!/usr/bin/env bash
# Build the GitHub Pages demo (sample data, no backend) into ../docs.
# Run from anywhere:  bash frontend/scripts/build-pages-demo.sh
# Then in GitHub: Settings > Pages > Deploy from a branch > this branch, /docs.
set -euo pipefail
cd "$(dirname "$0")/.."
REPO_NAME="${REPO_NAME:-Harvest_hub}"
REACT_APP_DEMO=1 PUBLIC_URL="/${REPO_NAME}" GENERATE_SOURCEMAP=false npx react-scripts build
rm -rf ../docs
cp -r build ../docs
touch ../docs/.nojekyll
echo "Demo written to $(cd ../docs && pwd)"
