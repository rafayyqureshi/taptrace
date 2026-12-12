const assert = require("node:assert/strict");
const { test } = require("node:test");
const E = require("../web/sound.js");
require("../web/model.js");
const { train, test: held } = globalThis.EchoBank;

function near(actual, expected, tol = 1e-7) {
  assert.ok(
    Math.abs(actual - expected) < tol,
    `${actual} differs from ${expected}`,
  );
}
const tone = (hz) =>
  Float32Array.from({ length: E.LENGTH }, (_, i) =>
    Math.sin((2 * Math.PI * hz * i) / E.RATE),
  );

test("seeded waveforms are repeatable, finite, normalized and distinct", () => {
  for (let type = 0; type < 5; type++) {
    const x = E.synth(type, 1001);
    assert.equal(x.length, 38400);
    assert.deepEqual(x, E.synth(type, 1001));
    assert.notDeepEqual(x, E.synth(type, 1002));
    near(
      x.reduce((max, z) => Math.max(max, Math.abs(z)), 0),
      0.78,
    );
    assert.ok(x.every(Number.isFinite));
  }
});

test("three isolated sinusoids yield their expected centroid and mel peak", () => {
  for (const freq of [1000, 2000, 6000]) {
    const { matrix, vector, centroid } = E.analyze(tone(freq));
    near(centroid, freq, 0.01);
    assert.equal(matrix.length, 237 * 64);
    assert.equal(vector.length, 192);
    near(Math.hypot(...vector), 1);
    assert.ok(matrix.every((x) => x >= -80 && x <= 0));
    const peak = matrix.indexOf(Math.max(...matrix)) % 64;
    const expected =
      Math.round((65 * Math.log(1 + freq / 700)) / Math.log(1 + 8000 / 700)) -
      1;
    assert.equal(peak, expected);
  }
});

test("relative log-power signature is invariant to uniform gain", () => {
  const s = E.synth(3, 88);
  const a = E.analyze(s);
  const b = E.analyze(s.map((x) => x * 0.25));
  near(E.similarity(a.vector, b.vector), 1);
  near(a.centroid, b.centroid);
});

test("cropping detects the highest energy region and tapers boundaries", () => {
  const x = new Float32Array(E.LENGTH + 2 * E.RATE);
  x.fill(0.4, E.RATE, E.RATE + E.LENGTH);
  const crop = E.crop(x);
  assert.equal(crop.start, 1);
  assert.equal(crop.duration, 4.4);
  near(crop.samples[200], 0.78);
  assert.equal(crop.samples[0], 0);
  assert.equal(crop.samples.at(-1), 0);
  assert.equal(crop.samples.length, E.LENGTH);
});

test("short clips pad to the fixed duration without changing source data", () => {
  const x = new Float32Array(8000).fill(0.25);
  const crop = E.crop(x);
  assert.equal(crop.duration, 0.5);
  assert.equal(crop.start, 0);
  assert.equal(crop.samples.length, E.LENGTH);
  assert.ok(crop.samples.subarray(x.length).every((x) => x === 0));
  assert.equal(x[0], 0.25);
});

test("rejects empty, non-finite, silent, and wrong-length input", () => {
  assert.throws(() => E.crop(new Float32Array()), /no samples/);
  assert.throws(() => E.crop(new Float32Array([NaN])), /invalid/);
  assert.throws(() => E.crop(new Float32Array(1000)), /silent/);
  assert.throws(() => E.analyze(new Float32Array(E.LENGTH)), /usable signal/);
  assert.throws(() => E.analyze(new Float32Array(512)), /2.4 second/);
});

test("plurality wins over top match and a tie favors the closer family", () => {
  const make = (type, x) => ({ type, vector: [x, Math.sqrt(1 - x * x)] });
  const data = [make(0, 0.97), make(1, 0.85), make(1, 0.82), make(0, 0.6)];
  const r = E.classify([1, 0], data, 3);
  assert.equal(r.label, 1);
  assert.deepEqual(r.votes, [1, 2, 0, 0, 0]);
  near(r.best[0], 0.97);
  assert.equal(E.classify([1, 0], data, 4).label, 0);
  for (const invalid of [0, -1, 1.5, 5])
    assert.throws(() => E.classify([1, 0], data, invalid), RangeError);
});

test("reference and held-out split are balanced and disjoint, all 120 vectors regenerate", () => {
  const all = [...train, ...held];
  assert.equal(new Set(all.map((item) => item.seed)).size, 120);
  for (const type of [0, 1, 2, 3, 4]) {
    assert.equal(train.filter((x) => x.type === type).length, 16);
    assert.equal(held.filter((x) => x.type === type).length, 8);
  }
  for (const item of all) {
    const rebuilt = E.analyze(E.synth(item.type, item.seed));
    near(rebuilt.centroid, item.centroid, 0.01);
    near(E.similarity(rebuilt.vector, item.vector), 1);
    assert.equal(item.vector.length, 192);
    for (let i = 0; i < 192; i++) near(item.vector[i], rebuilt.vector[i], 1e-6);
  }
});

test("default view and every allowed k reproduce the benchmark", () => {
  const baseline = E.evaluate(train, held, 5);
  assert.deepEqual(baseline.matrix, [
    [8, 0, 0, 0, 0],
    [0, 1, 7, 0, 0],
    [0, 0, 8, 0, 0],
    [0, 0, 0, 8, 0],
    [0, 0, 0, 0, 8],
  ]);
  near(baseline.perClass[1].recall, 1 / 8);
  near(baseline.perClass[2].precision, 8 / 15);
  near(baseline.macro, (3 + 2 / 9 + 16 / 23) / 5);
  for (const [k, n] of [
    [1, 36],
    [3, 33],
    [5, 33],
    [7, 33],
    [9, 31],
  ]) {
    const r = E.evaluate(train, held, k);
    assert.equal(r.correct, n);
    for (const { item, label } of r.records) {
      assert.equal(E.classify(item.vector, train, k).label, label);
    }
  }
  const query = E.analyze(E.synth(0, 70001));
  const r = E.classify(query.vector, train);
  assert.equal(r.ranked[0].item.name, "Chirp 14");
  near(r.ranked[0].score, 0.99192684, 1e-6);
  assert.deepEqual(r.votes, [5, 0, 0, 0, 0]);
});
