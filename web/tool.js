panel(
  "Rhythm search",
  "",
  btn("play", "▶︎  Play recording") +
    file("open", "Open audio", "audio/*") +
    btn("demo", "Demo audio") +
    btn("save", "↓  Best clip"),
  "<h2>Tap your pattern</h2><p>Tap at least three times or press the space bar. Pause for two seconds to start again.</p>" +
    btn("tap", "Tap  •  Space", true) +
    '<div id="beats"></div><div class="row">' +
    btn("clear", "Clear") +
    btn("try", "Try sample") +
    '</div><div id="ranks"></div>',
);
let rate = 22050,
  samples,
  beats,
  taps,
  matches,
  envelope = [],
  last = 0;
function load(data) {
  stop();
  samples = data;
  beats = Core.hits(data, rate);
  let n = Math.ceil(data.length / 240);
  envelope = seq(240, (i) =>
    data
      .subarray(i * n, i * n + n)
      .reduce((m, x) => Math.max(m, Math.abs(x)), 0),
  );
  preset();
}
function preset() {
  taps = [0, 0.25, 0.5, 1, 1.5];
  last = 0;
  rank();
}
function rank() {
  stop();
  matches = Core.search(beats, taps);
  el("beats").innerHTML =
    taps.map((t) => '<span class="hi">● </span>').join("") +
    " " +
    taps.length +
    " taps";
  el("save").disabled = !matches.length;
  el("ranks").innerHTML = matches.length
    ? matches
        .map(
          (m, i) =>
            '<button class="row" style="width:100%;justify-content:space-between;margin-bottom:8px" data-match="' +
            i +
            '"><span>▶︎ ' +
            m.time.toFixed(2) +
            's</span><span class="hi">' +
            m.score +
            " / 100</span></button>",
        )
        .join("") + "<p>Rhythm similarity · top non-overlapping clips</p>"
    : "<p>" +
      (taps.length < 3
        ? "Keep tapping…"
        : "No matching sequence of detected hits. Try a shorter pattern.") +
      "</p>";
  draw();
}
function draw(progress = -1) {
  clear();
  text("play", source ? "■  Stop" : "▶︎  Play recording");
  let duration = samples.length / rate,
    x = (t) => 40 + (t / duration) * 880;
  text("status", beats.length + " hits · " + fmt(duration) + " s");
  for (let i = 0; i <= 8; i++) {
    rect(40 + i * 110, 70, 1, 245, "#282a2a");
    label(
      fmt((i * duration) / 8) + "s",
      40 + i * 110,
      339,
      "#a1a4ad",
      16,
      "center",
    );
  }
  matches.forEach((m, i) => {
    rect(
      x(m.time),
      68,
      x(m.end) - x(m.time) + 8,
      240,
      i ? "#ffacc42c" : "#ffaabb44",
    );
    label("#" + (i + 1), x(m.time), 51, accent);
  });
  envelope.forEach((e, i) => {
    let h = 2 + e * 156;
    rect(40 + (i * 880) / 240, 190 - h, 2.5, h * 2, accent);
  });
  if (progress >= 0) rect(x(progress), 64, 3, 246, "white");
  label("TAP PATTERN", 40, 396, "#adb5bd", 16);
  line(
    [
      [40, 441],
      [920, 441],
    ],
    "#373639",
  );
  taps.forEach((t) =>
    dot(40 + (t / Math.max(0.1, taps.at(-1))) * 880, 441, 9, accent),
  );
}
function play(start, end) {
  let a = Math.max(0, start - 0.035),
    b = Math.min(end + 0.24, samples.length / rate);
  listen(
    samples.slice(Math.floor(a * rate), Math.ceil(b * rate)),
    rate,
    (p) => draw(a + p * (b - a)),
    () => draw(),
  );
}
el("play").onclick = () => {
  if (source) {
    stop();
    draw();
  } else play(0, samples.length / rate);
};
el("ranks").onclick = (e) => {
  let m = matches[e.target.closest("button")?.dataset.match];
  if (m) play(m.time, m.end);
};
el("save").onclick = () => {
  let m = matches[0];
  save(
    "taptrace.wav",
    wav(
      samples.slice(
        Math.max(0, (m.time - 0.035) * rate),
        (m.end + 0.24) * rate,
      ),
      rate,
    ),
    "audio/wav",
  );
};
function tap() {
  let now = performance.now() / 1000;
  if (!last || now - last > 2 || taps.length > 11) taps = [];
  if (last && now - last < 0.1) return;
  taps.push(taps.length ? taps.at(-1) + now - last : 0);
  last = now;
  rank();
}
el("tap").onpointerdown = tap;
el("tap").onclick = (e) => {
  if (e.detail === 0) tap();
};
document.onkeydown = (e) => {
  if (e.code === "Space" && !e.repeat && !e.target.matches("input,select")) {
    e.preventDefault();
    tap();
  }
};
el("try").onclick = preset;
el("clear").onclick = () => {
  taps = [];
  last = 0;
  rank();
};
el("demo").onclick = () => {
  rate = 22050;
  load(Core.demo(rate));
};
read("open", async (f) => {
  audio ??= new AudioContext();
  let buffer = await audio.decodeAudioData(await f.arrayBuffer());
  if (buffer.duration > 180 || buffer.duration < 0.4)
    throw Error("Choose 0.4 to 180 seconds of audio.");
  rate = buffer.sampleRate;
  load(buffer.getChannelData(0));
});
el("demo").click();
