// EchoAtlas DSP core. Browser + Node, dependency-free.
(function (root) {
  "use strict";
  const RATE = 16000,
    DURATION = 2.4,
    LENGTH = RATE * DURATION;
  const SIZE = 512,
    HOP = 160,
    BANDS = 64,
    TAU = 2 * Math.PI;
  const FRAMES = Math.floor((LENGTH - SIZE) / HOP) + 1;
  const categories = ["Chirp", "Bell", "Pluck", "Pulse", "Hiss"];
  const names = [
    [
      "Aurora sweep",
      "Solar flare",
      "Rainbird",
      "North wind",
      "Marsh song",
      "Radio arc",
      "Skylark",
      "Glacier pass",
    ],
    [
      "Glass garden",
      "Copper rain",
      "Temple steps",
      "Chandelier",
      "Blue crystal",
      "Silver dust",
      "Midnight hour",
      "Little constellation",
    ],
    [
      "Amber strings",
      "Night guitar",
      "Acoustic sketch",
      "Sandstone",
      "Dry maple",
      "Lake ripple",
      "Tension wire",
      "Paper crane",
    ],
    [
      "Deep current",
      "Subterranean",
      "Orbit drum",
      "Slow bounce",
      "Dark matter",
      "Heartline",
      "Canyon floor",
      "Moon boots",
    ],
    [
      "Station static",
      "Tidal wash",
      "Snowfall",
      "City air",
      "Brush kit",
      "Radio snow",
      "Sea foam",
      "Late train",
    ],
  ];
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let v = Math.imul(a ^ (a >>> 15), 1 | a);
      v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normalize(x, peak = 0.78) {
    let max = 0;
    for (const n of x) {
      if (!Number.isFinite(n))
        throw Error("The audio contains invalid samples.");
      max = Math.max(max, Math.abs(n));
    }
    if (max < 1e-5)
      throw Error("This clip appears silent. Try another recording.");
    const scale = peak / max;
    for (let i = 0; i < x.length; i++) x[i] *= scale;
    return x;
  }
  // Choose the highest-energy complete window, scanning at 10 ms intervals.
  function crop(x) {
    if (!x.length) throw Error("The audio contains no samples.");
    let best = 0,
      start = 0,
      sum = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      if (!Number.isFinite(v))
        throw Error("The audio contains invalid samples.");
      sum += v * v;
      if (i >= LENGTH) sum -= x[i - LENGTH] ** 2;
      const offset = i - LENGTH + 1;
      if (
        offset >= 0 &&
        (offset % HOP === 0 || i === x.length - 1) &&
        sum > best
      ) {
        best = sum;
        start = offset;
      }
    }
    const samples = new Float32Array(LENGTH);
    const source = x.subarray(start, start + LENGTH);
    samples.set(source);
    const fade = Math.min(64, Math.floor(source.length / 4));
    for (let i = 0; i < fade; i++) {
      samples[i] *= i / fade;
      samples[source.length - 1 - i] *= i / fade;
    }
    return {
      samples: normalize(samples),
      start: start / RATE,
      duration: x.length / RATE,
    };
  }
  function synth(type, seed) {
    const rand = rng(seed),
      x = new Float32Array(LENGTH);
    const base = [
      310 + rand() * 560,
      220 + rand() * 540,
      130 + rand() * 410,
      55 + rand() * 95,
      0,
    ][type];
    const count = (type === 1 ? 2 : 4) + Math.floor(rand() * 4);
    let low = 0;
    const bed = 0.0004 + rand() * 0.0025;
    for (let i = 0; i < LENGTH; i++) {
      const n = 2 * rand() - 1;
      low = 0.91 * low + 0.09 * n;
      x[i] = bed * (low * 2.1 + n * 0.19);
    }
    for (let j = 0; j < count; j++) {
      const at = Math.floor(LENGTH * ((j + 0.04 + rand() * 0.1) / count));
      const f = base * 2 ** ([0, 5, 7, 9, 12][Math.floor(rand() * 5)] / 12);
      const gain = 0.45 + rand() * 0.55;
      const width = (DURATION / count) * (0.63 + 0.32 * rand());
      const slope = (rand() > 0.32 ? 1 : -0.55) * (0.7 + rand() * 1.4);
      const decay = type === 1 ? 2.4 + rand() * 6 : 5 + rand() * 11;
      const damping = 0.2 + 0.74 * rand();
      let phase = 0,
        noise = 0;
      const span = type === 1 ? 1.7 : type === 2 ? 0.95 : width;
      for (let n = 0; n < span * RATE && n + at < LENGTH; n++) {
        const t = n / RATE,
          z = t / width;
        const white = rand() * 2 - 1;
        noise = damping * noise + (1 - damping) * white;
        let y = 0;
        if (type === 0) {
          const hz =
            f *
            (1 +
              slope * (z - 0.1) +
              0.16 * Math.sin(6 * z) +
              0.07 * Math.sin(32 * z));
          phase += (TAU * Math.max(110, hz)) / RATE;
          y = Math.sin(phase);
          for (let h = 2; h <= 9 && h * hz < 7600; h++)
            y += Math.sin(h * phase + 0.8 * Math.sin(h * 15 * z)) / h ** 1.6;
          y = (y + 0.014 * noise) * Math.sin(z * Math.PI) ** 1.5;
        } else if (type === 1 || type === 2) {
          const ratios =
            type === 1
              ? [1, 2.04, 3.12, 4.29, 5.43, 6.68]
              : [1, 2, 3, 4, 5, 6, 7];
          for (let h = 0; h < ratios.length && f * ratios[h] < 7600; h++) {
            y +=
              (Math.sin(TAU * f * ratios[h] * t) *
                Math.exp(-decay * t * (1 + h * 0.24))) /
              (h + 1);
          }
          y += noise * Math.exp(-100 * t) * (type === 1 ? 0.15 : 0.42);
        } else if (type === 3) {
          phase += (TAU * f * (0.6 + 1.6 * Math.exp(-23 * t))) / RATE;
          y =
            Math.sin(phase) * Math.exp(-11 * t) +
            white * 0.18 * Math.exp(-95 * t);
        } else {
          y =
            (white - noise) *
            (0.3 + 0.7 * Math.sin(Math.PI * z)) *
            Math.exp(-z * 2.8);
        }
        x[at + n] += y * gain * Math.min(1, t * 500);
      }
    }
    for (let i = 0; i < LENGTH; i++)
      x[i] *= Math.min(1, i / 96, (LENGTH - i - 1) / 96);
    return normalize(x);
  }
  const hzMel = (f) => 2595 * Math.log10(1 + f / 700);
  const melHz = (m) => 700 * (10 ** (m / 2595) - 1);
  const maxMel = hzMel(RATE / 2);
  const bin = (j) => melHz((j * maxMel) / (BANDS + 1));
  const filters = Array.from({ length: BANDS }, (_, b) => {
    const low = bin(b),
      mid = bin(b + 1),
      high = bin(b + 2);
    const pairs = [];
    for (let i = 1; i <= SIZE / 2; i++) {
      const f = (i * RATE) / SIZE;
      const w = Math.min((f - low) / (mid - low), (high - f) / (high - mid));
      if (w > 0) pairs.push(i, w);
    }
    return pairs;
  });
  const index = Array.from({ length: SIZE }, (_, i) =>
    parseInt(i.toString(2).padStart(9, "0").split("").reverse().join(""), 2),
  );
  const taper = index.map((i) => 0.5 - 0.5 * Math.cos((TAU * i) / (SIZE - 1)));
  const cos = index.map((_, i) => Math.cos((TAU * i) / SIZE));
  const sin = index.map((_, i) => -Math.sin((TAU * i) / SIZE));
  function powerSpectrum(samples, start, re, im) {
    im.fill(0);
    for (let i = 0; i < SIZE; i++) re[i] = samples[start + index[i]] * taper[i];
    for (let half = 1; half < SIZE; half *= 2) {
      const step = SIZE / (2 * half);
      for (let k = 0; k < SIZE; k += 2 * half) {
        for (let j = 0; j < half; j++) {
          const a = k + j,
            b = a + half,
            c = cos[j * step],
            s = sin[j * step];
          const r = re[b] * c - im[b] * s;
          const q = re[b] * s + im[b] * c;
          re[b] = re[a] - r;
          im[b] = im[a] - q;
          re[a] += r;
          im[a] += q;
        }
      }
    }
    for (let i = 0; i <= SIZE / 2; i++) re[i] = re[i] * re[i] + im[i] * im[i];
  }
  function analyze(samples) {
    if (samples.length !== LENGTH)
      throw Error("Analysis expects a 2.4 second buffer.");
    const re = new Float64Array(SIZE),
      im = new Float64Array(SIZE);
    const matrix = new Float32Array(BANDS * FRAMES);
    let peak = 0,
      power = 0,
      moment = 0;
    for (let t = 0; t < FRAMES; t++) {
      powerSpectrum(samples, t * HOP, re, im);
      for (let i = 1; i <= SIZE / 2; i++) {
        power += re[i];
        moment += i * re[i];
      }
      for (let b = 0; b < BANDS; b++) {
        const weights = filters[b];
        let sum = 0;
        for (let i = 0; i < weights.length; i += 2)
          sum += re[weights[i]] * weights[i + 1];
        peak = Math.max(peak, sum);
        matrix[t * BANDS + b] = sum;
      }
    }
    if (!(peak > 0) || !Number.isFinite(peak))
      throw Error("No usable signal. Choose a different recording.");
    const vector = new Float64Array(BANDS * 3);
    for (let t = 0; t < FRAMES; t++) {
      for (let b = 0; b < BANDS; b++) {
        const i = t * BANDS + b;
        const db = Math.min(
          0,
          Math.max(-80, 10 * Math.log10(matrix[i] / peak)),
        );
        matrix[i] = db;
        const y = Math.max(0, 1 + db / 56);
        vector[b] += y;
        vector[b + BANDS] += y * y;
        if (t)
          vector[b + 2 * BANDS] += Math.abs(
            y - Math.max(0, 1 + matrix[i - BANDS] / 56),
          );
      }
    }
    for (let i = 0; i < BANDS; i++) {
      const mean = (vector[i] /= FRAMES);
      vector[BANDS + i] = Math.sqrt(
        Math.max(0, vector[BANDS + i] / FRAMES - mean * mean),
      );
      vector[2 * BANDS + i] *= 4 / (FRAMES - 1);
    }
    const norm = Math.hypot(...vector);
    for (let i = 0; i < vector.length; i++) vector[i] /= norm;
    return { matrix, vector, centroid: (moment * RATE) / (SIZE * power) };
  }
  function similarity(a, b) {
    let dot = 0;
    for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
    return Math.min(1, dot);
  }
  function entry(type, i, held) {
    const seed = (held ? 70001 : 10001) + type * 100 + i;
    const samples = synth(type, seed);
    const { vector, centroid } = analyze(samples);
    const name = held
      ? names[type][i]
      : categories[type] + " " + String(i + 1).padStart(2, "0");
    return { type, name, seed, vector, centroid, held };
  }
  function bank(held = false) {
    return categories.flatMap((_, type) =>
      Array.from({ length: held ? 8 : 16 }, (__, i) => entry(type, i, held)),
    );
  }
  function classify(vector, train, k = 5) {
    if (!Number.isInteger(k) || k < 1 || k > train.length)
      throw RangeError("Invalid neighbor count.");
    const ranked = train
      .map((item) => ({ item, score: similarity(vector, item.vector) }))
      .sort((a, b) => b.score - a.score);
    const votes = categories.map(() => 0),
      best = categories.map(() => 0);
    for (const { item, score } of ranked)
      best[item.type] = Math.max(best[item.type], score);
    for (const { item } of ranked.slice(0, k)) votes[item.type]++;
    const label = ranked.find(
      ({ item }) => votes[item.type] === Math.max(...votes),
    ).item.type;
    return { label, ranked, votes, best };
  }
  function evaluate(train, test, k = 5) {
    const matrix = categories.map(() => categories.map(() => 0));
    const records = test.map((item) => {
      const { label } = classify(item.vector, train, k);
      matrix[item.type][label]++;
      return { item, label };
    });
    const correct = matrix.reduce((n, row, i) => n + row[i], 0);
    const perClass = matrix.map((row, i) => {
      const tp = row[i],
        predicted = matrix.reduce((n, r) => n + r[i], 0);
      const actual = row.reduce((n, a) => n + a, 0);
      return {
        precision: tp / (predicted || 1),
        recall: tp / (actual || 1),
        f1: (2 * tp) / (predicted + actual || 1),
      };
    });
    return {
      matrix,
      records,
      correct,
      perClass,
      macro: perClass.reduce((s, x) => s + x.f1, 0) / categories.length,
    };
  }
  const API = {
    RATE,
    DURATION,
    LENGTH,
    FRAMES,
    BANDS,
    SIZE,
    HOP,
    categories,
    normalize,
    crop,
    synth,
    hzMel,
    maxMel,
    analyze,
    bank,
    entry,
    similarity,
    classify,
    evaluate,
  };
  if (typeof module !== "undefined") module.exports = API;
  else root.Echo = API;
})(globalThis);
