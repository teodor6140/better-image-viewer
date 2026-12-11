#!/usr/bin/env bash
set -euo pipefail

if [[ "$1" != "chrome" && "$1" != "firefox" ]]; then
	echo "first arg must be 'firefox' or 'chrome'" >&2
	exit 1
fi
BROWSER=$1

echo "building for $BROWSER"
rm -rf ./$BROWSER/ $BROWSER.zip
mkdir $BROWSER
cp -vr options.js options.html viewer.js background.js resources _locales ./$BROWSER/
cp -v manifest$([[ $BROWSER == "firefox" ]] && echo "-firefox").json ./$BROWSER/manifest.json
pushd $BROWSER
zip -r ../$BROWSER.zip .
popd
