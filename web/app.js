"use strict";
const E = Echo;
const { train, test } = EchoBank;
const { categories: families, DURATION: duration } = E;
const $ = (id) => document.getElementById(id);
const main = $("main"),
  modal = $("modal");
const icons = {
  ...shapes,
  repeat:
    '<path d="M4 10V8a3 3 0 0 1 3-3h13m-3-3 3 3-3 3M20 14v2a3 3 0 0 1-3 3H4m3-3-3 3 3 3"/>',
  sound: '<path d="M2 11v2m4-6v10m4-15v20m4-17v14m4-11v8m4-6v4"/>',
  compare: '<path d="M10 3v18m4-18v18M6 6H3v12h3m12-12h3v12h-3"/>',
};
const icon = (name, size = 18) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="' +
  size +
  '" height="' +
  size +
  '" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.85">' +
  icons[name] +
  "</svg>";
document
  .querySelectorAll("[data-icon]")
  .forEach((i) => (i.outerHTML = icon(i.dataset.icon)));
const escapeHTML = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const pct = (v) => (v * 100).toFixed(1) + "%";
const time = (v) => v.toFixed(2) + "s";
let current = test[0],
  k = 5,
  screen = "lab",
  graph = "mel",
  loop = false,
  samples = [],
  filter = "all",
  cell = null;
let pos = 0,
  analysis = null,
  score = null,
  compared = null,
  sound = null,
  actx = null,
  toastTimer,
  raf,
  loading = false;
const cache = new Map();
function audio(item) {
  if (item.samples) return item.samples;
  if (!cache.has(item.seed))
    cache.set(item.seed, E.synth(item.type, item.seed));
  return cache.get(item.seed);
}
function analyze() {
  if (!analysis) analysis = E.analyze(audio(current));
  score = E.classify(analysis.vector, train, k);
}
function notify(msg) {
  clearTimeout(toastTimer);
  if (modal.open) {
    $("modal-note").textContent = msg;
    return;
  }
  $("notice").textContent = msg;
  $("notice").hidden = false;
  toastTimer = setTimeout(() => ($("notice").hidden = true), 5000);
}
function kPicker() {
  return (
    '<label class="klabel"><select id="neighbors" aria-label="Number of neighbors">' +
    [1, 3, 5, 7, 9]
      .map(
        (n) =>
          '<option value="' +
          n +
          '" ' +
          (n === k ? "selected" : "") +
          ">k = " +
          n +
          "</option>",
      )
      .join("") +
    "</select>" +
    icon("chevron-down") +
    "</label>"
  );
}
function playButton(id, label, primary = false) {
  return (
    '<button data-play="' +
    id +
    '" data-label="' +
    escapeHTML(label) +
    '" data-paused="true" aria-label="Play ' +
    escapeHTML(label) +
    '" class="play ' +
    (primary ? "lime" : "") +
    '">' +
    icon("play") +
    "</button>"
  );
}
function emblem(type) {
  const lines = [];
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12;
    const amp = [
      Math.sin(a * Math.PI) * (0.67 + 0.3 * Math.sin(a * 9)),
      Math.exp(-2 * a) * Math.abs(Math.sin(7 * a)),
      (1 - a) ** 1.5,
      i % 5 < 2 ? 0.84 : 0.15,
      0.4 + 0.5 * Math.abs(Math.sin(i * 12.07)),
    ][type];
    const h = 3 + 17 * amp;
    lines.push(
      '<path d="M' + (3 + i * 4) + " " + (25 - h) + "v" + 2 * h + '"/>',
    );
  }
  return (
    '<span class="glyph"><svg viewBox="0 0 50 50" aria-hidden="true" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">' +
    lines.join("") +
    "</svg></span>"
  );
}
function prediction() {
  const label = score.label;
  const rows = families
    .map((name, i) => ({ name, i, value: score.best[i] }))
    .sort((a, b) => b.value - a.value)
    .map(
      ({ name, i, value }) =>
        '<div class="metric ' +
        (label === i ? "winner" : "") +
        '"><span>' +
        name +
        '</span><div class="track"><div style="width:' +
        pct(value) +
        '"></div></div><strong>' +
        value.toFixed(3) +
        "</strong></div>",
    )
    .join("");
  return `<div class="row"><h2>${icon("brain-circuit")}Prediction</h2>${kPicker()}</div>
  <div class="pitch">${emblem(label)}<div><h3>${families[label]}</h3><p class="meta">${score.votes[label]} of ${k} neighbors voted</p></div></div>
  <div class="rule"><div class="label">Best similarity by family</div>${rows}</div>
  <p class="fine">Cosine scores measure resemblance to synthetic sounds. They aren’t probabilities.</p>`;
}
function lab() {
  analyze();
  const file = current.type === undefined;
  const detail = file
    ? current.duration > duration
      ? " · Excerpt at " + time(current.start)
      : current.duration < duration
        ? " · Padded from " + time(current.duration)
        : ""
    : "";
  main.innerHTML = `<div class="bar">
    <div><div class="titleline"><h1 title="${escapeHTML(current.name)}">${escapeHTML(current.name)}</h1><span class="badge">${file ? "Local file" : "Synthetic"}</span></div>
    <div class="meta">2.40 s <b>·</b> 16 kHz <b>·</b> Mono${detail}</div></div>
    <div class="cluster controls"><button id="shuffle">${icon("shuffle")}Shuffle sample</button><button id="reset" class="reset" title="Reset lab" aria-label="Reset lab">${icon("rotate-ccw")}</button></div>
  </div>
  <div class="split">
    <div class="panel signal">
      <div class="row"><h2>${icon("sound")}Signal view</h2><div class="segment">${[
        ["mel", "Spectrogram"],
        ["wave", "Waveform"],
      ]
        .map(
          ([id, label]) =>
            '<button data-graph="' +
            id +
            '" class="' +
            (graph === id ? "active" : "") +
            '" aria-pressed="' +
            (graph === id) +
            '">' +
            label +
            "</button>",
        )
        .join("")}</div></div>
      <div class="figure"><div class="plot" id="main-plot" title="Select a time to seek"><canvas id="plot" aria-label="Audio visualization over 2.40 seconds"></canvas><div id="playhead" hidden></div><div id="cursor" hidden></div><div id="reading" hidden></div></div><div class="scale" id="legend"></div></div>
      <div class="transport">${playButton("main", current.name, true)}
      <div class="scrub"><canvas id="scrub" aria-hidden="true"></canvas><input type="range" aria-label="Playback position in seconds" min="0" max="2.4" step=".01" id="seek" value="${pos}"></div>
      <div class="time"><span id="now">${time(pos)}</span><span class="duration"> / 2.40s</span></div>
      <button class="bare ${loop ? "on" : ""}" id="loop" title="Loop main clip" aria-label="Loop main clip" aria-pressed="${loop}">${icon("repeat")}</button></div>
    </div>
    <div class="panel prediction" id="prediction">${prediction()}</div>
  </div>
  <section><div class="row"><h2>Nearest matches</h2><span class="fine">Ranked by cosine similarity</span></div>
  <div class="grid">${score.ranked
    .slice(0, 3)
    .map(
      ({ item, score }, i) => `
    <article class="match"><div class="match-head">${playButton(item.seed, item.name)}<h3 class="match-name">${item.name}</h3><span class="score">${score.toFixed(3)}</span></div>
    <div class="mini"><canvas aria-hidden="true" id="match-${i}"></canvas></div>
    <div class="row"><span class="fine">${Math.round(item.centroid)} Hz centroid</span><button class="quiet" data-compare="${i}" aria-label="Compare ${item.name}">${icon("compare")} Compare</button></div></article>`,
    )
    .join("")}
  </div></section>`;
  function seek(seconds) {
    pos = seconds;
    if (sound?.id === "main") {
      halt(false);
      start("main");
    } else tick();
  }
  $("seek").oninput = (e) => seek(+e.target.value);
  const plot = $("main-plot");
  const ratio = (x, w) => Math.min(1, Math.max(0, x / w));
  plot.onclick = (e) => {
    const bounds = plot.getBoundingClientRect();
    seek(duration * ratio(e.clientX - bounds.left, bounds.width));
  };
  plot.onpointermove = (e) => {
    if (e.pointerType === "touch") return;
    const bounds = plot.getBoundingClientRect();
    const x = ratio(e.clientX - bounds.left, bounds.width);
    const y = 1 - ratio(e.clientY - bounds.top, bounds.height);
    const seconds = x * duration;
    const frame = Math.round(x * (E.FRAMES - 1));
    const band = Math.round(y * (E.BANDS - 1));
    const hz = Math.round(
      700 * (10 ** ((E.maxMel * (band + 1)) / (E.BANDS + 1) / 2595) - 1),
    );
    const db = analysis.matrix[frame * E.BANDS + band].toFixed(1);
    const value =
      graph === "mel"
        ? hz + " Hz · " + db + " dB"
        : audio(current)[Math.round(x * (E.LENGTH - 1))].toFixed(3);
    $("reading").textContent = time(seconds) + " · " + value;
    $("reading").style.left = x > 0.5 ? "10px" : "auto";
    $("reading").style.right = x > 0.5 ? "auto" : "10px";
    $("cursor").style.left = x * 100 + "%";
    $("reading").hidden = $("cursor").hidden = false;
  };
  plot.onpointerleave = () => {
    $("reading").hidden = $("cursor").hidden = true;
  };
  $("loop").onclick = () => {
    loop = !loop;
    $("loop").setAttribute("aria-pressed", loop);
    $("loop").classList.toggle("on", loop);
    if (sound?.id === "main") sound.source.loop = loop;
  };
  $("shuffle").onclick = () => {
    const pool = test.filter((item) => item.type !== current.type);
    choose(pool[Math.floor(Math.random() * pool.length)]);
  };
  $("reset").onclick = () => {
    k = 5;
    loop = false;
    graph = "mel";
    filter = "all";
    cell = null;
    choose(test[0]);
    notify(
      "Lab reset. Local clips stay in the library until removed or reloaded.",
    );
  };
}
function tile(item) {
  const id = item.seed;
  return `<article class="tile sample">
    <div class="plot"><canvas data-item="${id}" aria-hidden="true"></canvas></div>
    <div class="row"><h3 class="mini-title" title="${escapeHTML(item.name)}">${escapeHTML(item.name)}</h3>
    ${item.type === undefined ? '<button class="bare" aria-label="Remove local clip" title="Remove local clip" data-remove="' + id + '">' + icon("trash-2") + "</button>" : '<span class="badge">' + families[item.type] + "</span>"}</div>
    <div class="row">${playButton(id, item.name)}<button class="quiet" data-choose="${id}" aria-label="Analyze ${escapeHTML(item.name)}">Analyze</button></div>
  </article>`;
}
function library() {
  const options = [
    ["all", "All sounds"],
    ...families.map((x, i) => [String(i), x]),
    ...(samples.length ? [["local", "Local files"]] : []),
  ];
  const list = [...samples, ...test].filter(
    (item) =>
      filter === "all" ||
      (filter === "local"
        ? item.type === undefined
        : String(item.type) === filter),
  );
  main.innerHTML = `<div class="bar"><div><h1>Sample library</h1><p class="meta">40 held-out synthetic clips${samples.length ? " and " + samples.length + " local clips" : ""}. Labels show the source family.</p></div></div>
    <div class="filters">${options.map(([id, label]) => '<button data-filter="' + id + '" aria-pressed="' + (filter === id) + '" class="' + (filter === id ? "selected" : "") + '">' + label + "</button>").join("")}</div>
    <div class="library-grid">${list.map(tile).join("")}</div>`;
}
function evaluation() {
  const r = E.evaluate(train, test, k);
  const list = r.records.filter(({ item, label }) =>
    cell ? cell[0] === item.type && cell[1] === label : label !== item.type,
  );
  const titles = families.map((name) => "<span>" + name + "</span>").join("");
  const matrix = r.matrix
    .map(
      (row, i) =>
        '<span class="name">' +
        families[i] +
        "</span>" +
        row
          .map(
            (n, j) =>
              '<button class="' +
              (n ? (i === j ? "positive" : "mistake") : "") +
              '" data-cell="' +
              i +
              "-" +
              j +
              '" aria-label="Actual ' +
              families[i] +
              ", predicted " +
              families[j] +
              ", " +
              n +
              ' samples" aria-pressed="' +
              (cell?.[0] === i && cell?.[1] === j) +
              '">' +
              n +
              "</button>",
          )
          .join(""),
    )
    .join("");
  main.innerHTML = `<div class="bar"><div><h1>Model evaluation</h1><p class="meta">Same generator, separate seeds. Explore how neighbor count changes the vote.</p></div>${kPicker()}</div>
  <div class="summary">
    <div class="panel"><span class="label">Accuracy</span><h3>${pct(r.correct / test.length)}</h3><p class="fine">${r.correct} of ${test.length} clips classified correctly</p></div>
    <div class="panel"><span class="label">Macro F1</span><h3>${r.macro.toFixed(3)}</h3><p class="fine">Each family contributes equally</p></div>
    <div class="panel"><span class="label">Held out</span><h3>40 clips</h3><p class="fine">8 per family, 80 separate references</p></div>
  </div>
  <div class="split evaluation"><div class="panel"><h2>Confusion matrix</h2><p class="meta">Rows show actual labels and columns show predictions. Select any cell to inspect its clips below.</p>
  <div class="matrix"><span></span>${titles}${matrix}</div></div>
  <div class="panel"><h2>Class metrics</h2><div class="class-scores"><span class="name">Family</span><span>Precision</span><span>Recall</span><span>F1</span>
  ${r.perClass.map((m, i) => '<strong class="name">' + families[i] + "</strong>" + [m.precision, m.recall, m.f1].map((x) => "<strong>" + x.toFixed(3) + "</strong>").join("")).join("")}</div>
  <p class="fine rule">An undefined metric scores zero. The bell and pluck generators share decaying harmonics. This benchmark measures similarity within the simulator, not real-world accuracy.</p></div></div>
  <section id="cases"><div class="row"><h2>${cell ? families[cell[0]] + " predicted as " + families[cell[1]] : "Misclassified samples"} (${list.length})</h2>
  ${cell ? '<button id="clear-cell">Show all errors</button>' : ""}</div>
  ${list.length ? '<div class="library-grid">' + list.map(({ item }) => tile(item)).join("") + "</div>" : '<p class="meta">No clips match this selection.</p>'}</section>`;
}
function openDialog(title, content) {
  halt();
  modal.innerHTML =
    '<div class="row"><h2 id="dialog-title">' +
    title +
    '</h2><button class="bare" aria-label="Close" id="close">' +
    icon("x") +
    "</button></div>" +
    content +
    '<p id="modal-note" role="status"></p>';
  modal.showModal();
  modal.scrollTop = 0;
  $("close").onclick = () => modal.close();
}
modal.onclose = () => {
  halt();
  compared = null;
  modal.innerHTML = "";
};
modal.onclick = (e) => {
  if (
    e.target === modal &&
    (e.clientX < modal.offsetLeft ||
      e.clientX > modal.offsetLeft + modal.offsetWidth ||
      e.clientY < modal.offsetTop ||
      e.clientY > modal.offsetTop + modal.offsetHeight)
  )
    modal.close();
};
$("help").onclick = () => {
  openDialog(
    "How EchoAtlas works",
    `
  <h3>Choose a short sound</h3><p>Play the sample, shuffle to a new family, or import a browser-decodable file such as WAV or MP3. Use one file up to 12 MB and up to 90 seconds. Imported sounds stay in memory in this tab until removed or reloaded.</p>
  <h3>Read the signal</h3><p>The lab converts audio to mono at 16 kHz, takes the loudest 2.4-second window by energy and pads shorter clips with silence. Drag the small waveform to seek. In the spectrogram, higher pitches appear toward the top and brighter colors mean stronger relative energy.</p>
  <h3>Find a family</h3><p>Each of 64 mel bands contributes three features measuring average strength, variation and change over time. The model compares this 192-value signature to 80 synthetic reference clips using cosine similarity.</p>
  <p>The nearest k clips cast one vote each. The closest neighbor among tied families breaks a tie. Each bar shows the best individual match in a family, so the tallest bar may differ from the winning vote.</p>
  <h3>Inspect performance</h3><p>Change k in Prediction or Evaluation and inspect the mistakes. The model must pick one of five families, even for speech or music. A high score alone does not establish identity or confidence.</p>`,
  );
};
function compare(i) {
  const m = score.ranked[i];
  compared = m.item;
  const pair = [current, compared];
  const views = pair
    .map(
      (item, j) => `<div class="sample">
    <div class="row"><div class="mini-title"><strong>${j ? "Match" : "Query"} · ${escapeHTML(item.name)}</strong><div class="fine">${Math.round(j ? item.centroid : analysis.centroid)} Hz spectral centroid</div></div>${playButton(j ? item.seed : "query", item.name)}</div>
    <div class="plot"><canvas id="compare-${j}" aria-label="Log-mel spectrogram"></canvas></div></div>`,
    )
    .join("");
  openDialog(
    "Compare sounds",
    `<p>Cosine similarity <span class="score">${m.score.toFixed(4)}</span></p>${views}
    <p>Both plots use the same time and frequency axes, with brightness relative to each clip’s peak. Spectral centroid is the energy-weighted average frequency.</p>`,
  );
  drawCompare();
}

// Render one frame per source time step and one row per mel band.
// The browser interpolates this small image when drawing the scaled view.
const stops = [
  [0, 6, 12, 33],
  [0.15, 16, 25, 74],
  [0.31, 34, 44, 155],
  [0.46, 36, 92, 240],
  [0.61, 20, 182, 239],
  [0.76, 72, 244, 192],
  [0.88, 192, 250, 80],
  [1, 255, 254, 195],
];
const palette = Array.from({ length: 256 }, (_, i) => {
  let index = 1;
  while (stops[index][0] < i / 255) index++;
  const a = stops[index - 1],
    b = stops[index];
  const t = (i / 255 - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((j) => Math.round(a[j] + t * (b[j] - a[j])));
});
const rasterCache = new WeakMap();
function raster(samples, data) {
  if (rasterCache.has(samples)) return rasterCache.get(samples);
  const { matrix } = data || E.analyze(samples);
  const r = document.createElement("canvas");
  r.width = E.FRAMES;
  r.height = E.BANDS;
  const context = r.getContext("2d");
  const pixels = context.createImageData(r.width, r.height);
  for (let t = 0; t < E.FRAMES; t++) {
    for (let b = 0; b < E.BANDS; b++) {
      const db = matrix[t * E.BANDS + b];
      const rgb =
        palette[Math.min(255, Math.max(0, Math.round(((db + 80) / 80) * 255)))];
      const j = ((E.BANDS - 1 - b) * E.FRAMES + t) * 4;
      pixels.data[j] = rgb[0];
      pixels.data[j + 1] = rgb[1];
      pixels.data[j + 2] = rgb[2];
      pixels.data[j + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  rasterCache.set(samples, r);
  return r;
}
function setup(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * d)) canvas.width = Math.round(w * d);
  if (canvas.height !== Math.round(h * d)) canvas.height = Math.round(h * d);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}
function wave(ctx, w, h, series, step, color, progress = 1, gain = 0.57) {
  const N = Math.floor(w / step);
  ctx.lineWidth = Math.max(1, step * 0.61);
  ctx.lineCap = "round";
  for (let i = 0; i < N; i++) {
    let top = 0,
      bottom = 0;
    for (
      let j = Math.floor((i * series.length) / N);
      j < Math.floor(((i + 1) * series.length) / N);
      j++
    ) {
      top = Math.max(top, series[j]);
      bottom = Math.min(bottom, series[j]);
    }
    const x = (i + 0.5) * step;
    ctx.strokeStyle = i / N <= progress ? color : "#677c9b";
    ctx.beginPath();
    ctx.moveTo(x, h / 2 - top * h * gain - 0.4);
    ctx.lineTo(x, h / 2 - bottom * h * gain + 0.4);
    ctx.stroke();
  }
}
function chart(canvas, item, axes = true, mode = "mel") {
  const { ctx, w, h } = setup(canvas);
  if (!w || !h) return;
  const samples = audio(item);
  const mel = mode === "mel";
  if (mel)
    ctx.drawImage(
      raster(samples, item === current ? analysis : null),
      0,
      0,
      w,
      h,
    );
  else wave(ctx, w, h, samples, 2.1, "#baff55", 1, 0.5);
  if (!axes) return;
  const bottom = ctx.createLinearGradient(0, h - 42, 0, h);
  bottom.addColorStop(0, "rgba(3,10,28,0)");
  bottom.addColorStop(1, "rgba(3,10,28,0.88)");
  ctx.fillStyle = bottom;
  ctx.fillRect(0, h - 42, w, 42);
  const side = ctx.createLinearGradient(0, 0, 52, 0);
  side.addColorStop(0, "rgba(3,10,28,0.8)");
  side.addColorStop(1, "rgba(3,10,28,0)");
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 52, h);
  ctx.font = "12px ui-monospace, Consolas, monospace";
  ctx.fillStyle = "#d2e0fa";
  ctx.textBaseline = "middle";
  ctx.strokeStyle = "#bed5ff36";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  const ticks = mel
    ? h > 170
      ? [6000, 3000, 1500, 700, 300]
      : [5000, 1800, 500]
    : [0.75, 0.5, 0, -0.5, -0.75];
  for (const f of ticks) {
    const y =
      h *
      (mel
        ? 1 - (((E.BANDS + 1) * E.hzMel(f)) / E.maxMel - 0.5) / E.BANDS
        : (1 - f) / 2);
    if (y > h - 25) continue;
    ctx.beginPath();
    ctx.moveTo(43, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.fillText(mel && f >= 1000 ? f / 1000 + "k" : String(f), 10, y);
  }
  const count = w < 500 ? 4 : 6;
  for (let i = 0; i <= count; i++) {
    const x = (i * w) / count;
    ctx.textAlign = i === count ? "right" : i ? "center" : "left";
    ctx.fillText(
      ((duration * i) / count).toFixed(1) + "s",
      i === 0 ? 10 : i === count ? w - 10 : x,
      h - 13,
    );
    if (i && i < count) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h - 28);
      ctx.stroke();
    }
  }
}
function drawMain() {
  chart($("plot"), current, true, graph);
  $("legend").innerHTML =
    graph === "mel"
      ? '<span>64 mel bands · Hz</span><span class="key">−80 dB <span class="gradient"></span> 0 dB</span>'
      : "<span>Normalized amplitude</span><span>16 kHz</span>";
}
function drawCompare() {
  if (!compared || !modal.open) return;
  chart($("compare-0"), current);
  chart($("compare-1"), compared);
}
function drawSeek() {
  if (!$("scrub")) return;
  const { ctx, w, h } = setup($("scrub"));
  wave(ctx, w, h, audio(current), 3.1, "#bdff59", pos / duration);
  ctx.fillStyle = "#d0ff8a";
  ctx.fillRect(Math.max(0, Math.min(w - 2, (w * pos) / duration)), 2, 2, h - 4);
  $("now").textContent = time(pos);
  $("seek").value = pos;
  $("playhead").hidden = pos === 0;
  $("playhead").style.left = (100 * pos) / duration + "%";
}
function getItem(id) {
  if (id === "main" || id === "query") return current;
  return (
    samples.find((x) => String(x.seed) === String(id)) ||
    test.find((x) => x.seed === +id) ||
    train.find((x) => x.seed === +id)
  );
}
const miniObserver =
  "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          for (const { target: canvas, isIntersecting } of entries) {
            if (isIntersecting && canvas.isConnected) {
              chart(canvas, getItem(canvas.dataset.item), false);
              miniObserver.unobserve(canvas);
            }
          }
        },
        { rootMargin: "200px" },
      )
    : null;
function paint() {
  if (screen === "lab") {
    drawMain();
    drawSeek();
    const hues = ["#81d6f4", "#baafff", "#b9f56e"];
    score.ranked.slice(0, 3).forEach(({ item }, i) => {
      const { ctx, w, h } = setup($("match-" + i));
      wave(ctx, w, h, audio(item), 3.1, hues[i]);
    });
  } else {
    document.querySelectorAll("canvas[data-item]").forEach((canvas) => {
      if (miniObserver) miniObserver.observe(canvas);
      else chart(canvas, getItem(canvas.dataset.item), false);
    });
  }
  drawCompare();
}
let resize;
window.addEventListener("resize", () => {
  cancelAnimationFrame(resize);
  resize = requestAnimationFrame(paint);
});

// Each playback owns a fresh source. Only the main transport retains its offset.
function refreshPlay() {
  document.querySelectorAll("[data-play]").forEach((button) => {
    const playing = button.dataset.play === sound?.id;
    button.dataset.paused = !playing;
    button.innerHTML = icon(playing ? "pause" : "play");
    button.setAttribute(
      "aria-label",
      (playing ? (sound.id === "main" ? "Pause " : "Stop ") : "Play ") +
        button.dataset.label,
    );
  });
}
function position() {
  const elapsed = Math.max(0, actx.currentTime - sound.at) + sound.offset;
  return loop ? elapsed % duration : Math.min(duration, elapsed);
}
function halt(remember = true) {
  cancelAnimationFrame(raf);
  if (!sound) return;
  if (remember && sound.id === "main") pos = position();
  const source = sound.source;
  sound = null;
  source.onended = null;
  try {
    source.stop();
  } catch {}
  source.disconnect();
  refreshPlay();
  drawSeek();
}
function tick() {
  if (sound?.id === "main") {
    pos = position();
    raf = requestAnimationFrame(tick);
  }
  drawSeek();
}
function start(id) {
  const item = getItem(id);
  if (!item) return;
  if (sound) {
    const previous = sound.id;
    halt();
    if (previous === id) return;
  }
  try {
    if (!actx) actx = new AudioContext();
    const context = actx;
    const source = context.createBufferSource();
    const buffer = context.createBuffer(1, E.LENGTH, E.RATE);
    buffer.copyToChannel(audio(item), 0);
    source.buffer = buffer;
    source.loop = id === "main" && loop;
    const volume = context.createGain();
    volume.gain.value = 0.45;
    source.connect(volume).connect(context.destination);
    const offset = id === "main" && pos < duration ? pos : 0;
    sound = { source, id, at: context.currentTime, offset };
    if (context.state !== "running")
      context.resume().catch(() => {
        if (sound?.source === source) {
          halt();
          notify("Allow browser audio, then press play again.");
        }
      });
    source.onended = () => {
      if (sound?.source !== source) return;
      if (id === "main") pos = 0;
      halt(false);
    };
    source.start(0, offset);
    refreshPlay();
    if (id === "main") tick();
  } catch {
    halt(false);
    notify("Audio playback is unavailable in this browser.");
  }
}
function choose(item) {
  halt();
  current = item;
  analysis = null;
  pos = 0;
  if (location.hash !== "#lab") location.hash = "#lab";
  else render();
  window.scrollTo(0, 0);
}
function render() {
  if (modal.open) modal.close();
  halt();
  miniObserver?.disconnect();
  screen = ["library", "evaluation"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "lab";
  document.querySelectorAll("nav a").forEach((a) => {
    if (a.hash === "#" + screen) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.title =
    "EchoAtlas · " +
    { lab: "Sound lab", library: "Library", evaluation: "Evaluation" }[screen];
  if (screen === "lab") lab();
  else if (screen === "library") library();
  else evaluation();
  paint();
}
window.addEventListener("hashchange", () => {
  render();
  window.scrollTo(0, 0);
});
window.addEventListener("pagehide", () => halt());
document.addEventListener("click", (event) => {
  const el = event.target.closest("button");
  if (!el) return;
  const d = el.dataset;
  if (d.play) start(d.play);
  else if (d.choose) choose(getItem(d.choose));
  else if (d.compare) compare(+d.compare);
  else if (d.graph) {
    graph = d.graph;
    document.querySelectorAll("[data-graph]").forEach((b) => {
      b.classList.toggle("active", b.dataset.graph === graph);
      b.setAttribute("aria-pressed", b.dataset.graph === graph);
    });
    drawMain();
  } else if (d.filter) {
    filter = d.filter;
    render();
    document
      .querySelector('[data-filter="' + filter + '"]')
      .focus({ preventScroll: true });
  } else if (d.remove) {
    const item = getItem(d.remove);
    samples = samples.filter((s) => s !== item);
    if (current === item) {
      current = test[0];
      pos = 0;
      analysis = null;
    }
    if (!samples.length) filter = "all";
    render();
    notify("Local clip removed.");
  } else if (d.cell || el.id === "clear-cell") {
    cell = d.cell ? d.cell.split("-").map(Number) : null;
    render();
    if (cell)
      document
        .querySelector('[data-cell="' + d.cell + '"]')
        .focus({ preventScroll: true });
    $("cases").scrollIntoView({ block: "nearest" });
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id !== "neighbors") return;
  k = +e.target.value;
  if (screen === "lab") {
    analyze();
    $("prediction").innerHTML = prediction();
  } else {
    cell = null;
    render();
  }
  $("neighbors").focus({ preventScroll: true });
});
let serial = 0;
async function importFile(file) {
  if (!file || loading) return;
  if (file.size > 12000000 || !file.size) {
    notify("Choose a non-empty audio file up to 12 MB.");
    return;
  }
  if (samples.length >= 12) {
    notify("Remove a local clip in Library before adding another.");
    return;
  }
  if (modal.open) modal.close();
  halt();
  loading = true;
  $("upload").disabled = true;
  $("upload").textContent = "Decoding…";
  try {
    const context = new OfflineAudioContext(1, 1, E.RATE);
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    if (buffer.duration > 90) {
      notify("Select an audio clip up to 90 seconds long.");
      return;
    }
    const mono = new Float32Array(buffer.length);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const channel = buffer.getChannelData(ch);
      for (let i = 0; i < mono.length; i++)
        mono[i] += channel[i] / buffer.numberOfChannels;
    }
    let clip;
    try {
      clip = E.crop(mono);
      E.analyze(clip.samples);
    } catch (error) {
      notify(error.message);
      return;
    }
    const record = { ...clip, seed: "local-" + ++serial, name: file.name };
    samples.unshift(record);
    filter = "all";
    choose(record);
    notify("Audio analyzed locally. Find this clip in Library.");
  } catch {
    notify(
      "Could not decode this file. Try a short WAV or MP3 supported by your browser.",
    );
  } finally {
    loading = false;
    $("upload").disabled = false;
    $("upload").innerHTML = icon("upload") + "Import audio";
  }
}
$("upload").onclick = () => $("file").click();
$("file").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  importFile(file);
};
window.addEventListener("dragover", (e) => {
  if (!e.dataTransfer.types.includes("Files")) return;
  e.preventDefault();
  $("drop").hidden = false;
});
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) $("drop").hidden = true;
});
window.addEventListener("drop", (e) => {
  e.preventDefault();
  $("drop").hidden = true;
  if (e.dataTransfer.files.length !== 1)
    notify("Drop one audio file at a time.");
  else importFile(e.dataTransfer.files[0]);
});
render();
document.fonts?.ready.then(paint);
