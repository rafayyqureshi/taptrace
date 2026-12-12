# TapTrace
 
**Search audio by tapping.** Tap a rhythm from memory. Find its closest matches inside a recording, even when the tempo changes.

[Live demo](https://taptrace-rafay.netlify.app/) · [Technical notes](GUIDE.md) · [Release notes](RELEASE.md)

![TapTrace workspace](preview.webp)

## Try it

Listen to the three matching phrases in the demo, then tap a new rhythm.

## Approach

Energy changes locate candidate onsets. Log interval ratios compare rhythm independently of speed. Ranking covers consecutive detected hits, so extra beats and sustained sounds can confuse it. Similarity is a heuristic, not a probability.

The companion **Sound classifier** view lets you explore a second workflow. Explore a sound as a spectrogram and hear the closest matching reference clips in a synthetic audio library.

## Run locally

Serve the static directory with Python 3 and open [localhost](http://127.0.0.1:8000/).

    python -m http.server 8000 --bind 127.0.0.1 --directory web

Run the 11 checks with Node.js 22 or newer.

    npm test

## Layout

- `web/core.js` implements the new experiment, with interaction and rendering in `web/tool.js`.
- `web/lab.html` contains the companion workspace.
- `tests/` includes automated numerical and behavior checks.
- `GUIDE.md` documents the method, limitations and data.

Inputs are processed locally. No hosted API, secret or package installation is required for the demo. See the bundled notices for font, icon and data credits.

Part of Rafay Qureshi’s studio. Built with AI assistance.
