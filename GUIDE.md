# TapTrace

Energy changes locate candidate onsets. Log interval ratios compare rhythm independently of speed. Ranking covers consecutive detected hits, so extra beats and sustained sounds can confuse it. Similarity is a heuristic, not a probability.

## Lab companion

Open [Sound classifier](web/lab.html) for the separate EchoAtlas workspace. The following notes refer to that companion.

# EchoAtlas

EchoAtlas is a browser-based audio similarity lab. It generates reference audio, extracts a frequency signature from a query, classifies the query by nearest-neighbor voting, and lets you inspect individual successes and failures. No API key, backend, microphone permission, or external audio dataset is required.

## Try it

1. Open `web/index.html` in a modern browser or serve the contents of `web/` from any static directory. The files use relative paths. To preview locally with Python 3, run `python -m http.server 8000 --directory web` from this project directory.
2. Play **Aurora sweep**. The first query is a held-out chirp. Switch between the spectrogram and waveform. Hover over the large plot for a readout, click to seek, drag the small waveform or enable looping.
3. Compare **Chirp 14** with the query. The two plots share time and frequency scales. Each uses its own peak as the decibel reference. Listen for pitch patterns and the onset of individual notes.
4. Change the neighbor count in **Prediction**. One vote goes to each of the nearest k references. The bars show the strongest individual resemblance in each family. The winning family can differ from the top individual match.
5. Open **Evaluation** and select the row for Bell and the column for Pluck. Listen to one of the errors, analyze it, and compare its harmonics with its nearest references. Try k = 1 and inspect how the mistakes change.
6. Use **Library** to filter the held-out examples or **Import audio** to add a local recording. The reset control restores the starting query, view and model settings. Local clips remain until removed from Library or the page reloads.

## Inputs and privacy

The file picker and drop target accept one browser-decodable audio file at a time. Try WAV or MP3. Limits are 12 MB in decimal units, 90 seconds and 12 imported clips per session. Format support depends on the browser. The byte limit is checked before decoding. Duration is checked afterward, so highly compressed material can temporarily require additional memory.

The Web Audio API decodes at 16,000 samples per second. Channel values are averaged into mono, so opposite-phase stereo content can cancel. Longer recordings are reduced to the highest-energy 2.4-second window on a 10 ms grid, including the last available window. Shorter recordings receive zero padding. Input edges receive a fade of up to 64 samples. Peak amplitude is normalized to 0.78 for playback and analysis. Empty, effectively silent and invalid signals produce a readable error. Playback uses the processed excerpt and a fixed output gain of 0.45.

The app keeps recordings in tab memory. It does not send recordings to a server, store them in browser storage, or incorporate them into the evaluation set.

## How the model works

- **Data generation.** The five families are chirps, bells, plucked tones, low pulses and hiss. The deterministic synthesizer varies pitch, timing, envelopes, harmonics and noise. Each family has 16 reference clips and 8 held-out examples. Reference seeds start at 10001 and evaluation seeds at 70001. Each family adds its zero-based index times 100 and each clip adds its zero-based index.
- **Spectral analysis.** Split 38,400 mono samples into 512-sample Hann-windowed frames at a 160-sample hop. This produces 237 full frames. A radix-2 FFT supplies power at each positive frequency bin. A bank of 64 triangular filters spans 0 to 8 kHz with breakpoints equally spaced on the HTK mel scale, `m(f) = 2595 log10(1 + f / 700)`. Report each energy relative to the strongest time-band cell using `10 log10(E / Emax)`, floored at −80 dB. The plotted frames are stretched over the full clip for display, so timing is approximate near the boundaries.
- **Features.** Convert each cell to `y = max(0, 1 + dB / 56)`. For each band compute the time mean, population standard deviation and four times the mean absolute difference between consecutive frames. The factor of four gives the smaller temporal changes more influence. Concatenate these 192 numbers and divide by the vector’s Euclidean norm. Spectral centroid is a separate display metric computed from FFT power over all frames.
- **Retrieval.** Compare normalized vectors using their dot product, equivalent to cosine similarity. Rank all references by decreasing similarity and take a plurality vote among the first k. When several labels tie, choose the one with the nearest member. Scores are clipped to a maximum of 1 to absorb tiny numerical deviations. The bank stores precomputed vectors rounded to eight decimal places. The browser regenerates reference waveforms from seeds when needed.
- **Cost.** With F frames, transform size N, B bands and M references, FFT work costs O(F N log N). Each spectral bin contributes to at most two neighboring filters. The descriptor has D = 3B features. Exact retrieval costs O(MD) plus O(M log M) to rank all candidates. The small reference set makes exhaustive comparison practical.

## Validation

The evaluation uses all 40 held-out synthetic clips and the same fixed 80 references at every setting. Accuracy is the proportion of correct predictions. Per-family F1 equals `2 TP / (2 TP + FP + FN)`. Macro F1 is the unweighted mean across all five families. Undefined metrics use zero.

| Neighbors | Correct | Accuracy | Macro F1 |
| --- | --- | --- | --- |
| 1 | 36/40 | 90.0% | 0.893 |
| 3 | 33/40 | 82.5% | 0.784 |
| 5 (default) | 33/40 | 82.5% | 0.784 |
| 7 | 33/40 | 82.5% | 0.784 |
| 9 | 31/40 | 77.5% | 0.710 |

At k = 5, seven of eight bell clips are predicted as plucks. Both families use decaying, nearly harmonic partials, and the representation discards much of their temporal ordering. This class-level failure matters even when overall accuracy looks strong. The score for each family in the lab is a resemblance value, not a calibrated probability.

All references and evaluation clips come from the same synthesizer with separate seeds. The evaluation is exploratory because different k values are visible. It does not measure field performance, establish the best k for new data or provide an independent test after tuning. There is no unknown class. Speech, music, silence with background noise and unrelated sounds can still produce plausible-looking matches.

## Reproduce

Use Node.js 20 or later. No package installation is needed.

```sh
node tests/build.cjs
node --test tests/*.test.cjs
```

The first command regenerates `web/model.js` using `web/sound.js`. The second runs nine deterministic tests covering synthesis, three known frequencies, gain invariance, excerpt selection, padding, malformed input, vote tie-breaking, regeneration of all 120 vectors and the benchmark at each k. All nine passed with Node.js 24.24.0. These tests cover the signal engine and stored model. Browser codec support and physical speaker output require separate browser checks.

## Interview discussion

- Why use a compact signature? It is fast to inspect, easy to reproduce and works with a tiny bank. Two sounds can still share per-band statistics and differ in the order of their notes. Compare this representation against a sequence-based distance or a learned embedding on the same split.
- How would you improve the bell/pluck confusion? Test an explicit harmonic-spacing measure and a per-onset decay estimate. Use fresh validation seeds, then reserve an untouched test set to avoid selecting changes on reported scores.
- What changes for production? Gather licensed field recordings, split by recording session and source, measure per-class performance across devices and environments, then calibrate a rejection rule on representative out-of-domain audio. For large libraries, benchmark approximate search against exact retrieval.

## Technical references and credits

- [librosa frequency conversion reference](https://librosa.org/doc/latest/_modules/librosa/core/convert.html) describes the HTK mel convention.
- [MDN audio decoding](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData) and [buffer playback](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/start) document the browser audio interfaces.
- [scikit-learn nearest-neighbor classifier](https://scikit-learn.org/stable/modules/generated/sklearn.neighbors.KNeighborsClassifier.html) provides background on neighbor voting.
- The synthesizer, transform, filter bank, classifier, tests, brand mark and all example sounds are original to this demo. Inter and DM Sans are bundled under the SIL Open Font License. The bundled Lucide icon paths retain the applicable Lucide and Feather notices. No inference or visualization library is loaded at runtime.
