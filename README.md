# Better Image Viewer
BIV is a browser extension that improves the UI for viewing media files in a new tab. It currently supports images, audio/video and SVG files.

[Chrome Web Store](https://chromewebstore.google.com/detail/jcjlkommepijpligmjmoehccafolclei)

## Features
* Zoom in/out using the scroll wheel, pan by dragging
* Cycle between 100% zoom and best fit with left click / `Space` / `C`
* Rotation and mirroring. Works on videos too thanks to custom controls.
* Minimap
* Editable keyboard shortcuts

## Building
`./build.sh $BROWSER`, can be `firefox` or `chrome`, copies the relevant files into the directory `$BROWSER` and then zips it into `$BROWSER.zip`. Testing on Chromium doesn't require the build step and can be done by loading the repo as an unpacked extension.
