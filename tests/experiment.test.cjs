const test = require("node:test"),
  assert = require("node:assert/strict"),
  C = require("../web/core.js");
test("finds three phrases in audio", () => {
  let samples = C.demo(22050),
    hits = C.hits(samples, 22050),
    r = C.search(hits, [0, 0.25, 0.5, 1, 1.5]);
  assert.deepEqual(
    r.map((x) => Math.round(x.time * 2) / 2).sort((a, b) => a - b),
    [0.5, 5, 11],
  );
  assert.ok(r.every((m) => m.score > 90));
});
test("invariant to a tempo change", () => {
  assert.equal(C.search([0, 1, 2, 4], [0, 0.5, 1, 2])[0].score, 100);
  assert.deepEqual(C.hits(new Float32Array(1000), 100), []);
});
