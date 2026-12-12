const Core = (() => {
  function hits(a, rate) {
    const n = Math.max(1, Math.round(rate * 0.012)),
      powers = [];
    for (let i = 0; i < a.length; i += n) {
      let q = 0;
      for (let j = i; j < Math.min(i + n, a.length); j++) q += a[j] ** 2;
      powers.push(Math.sqrt(q / n));
    }
    const rise = powers.map((v, i) => Math.max(0, v - (powers[i - 1] || 0))),
      peak = rise.reduce((m, x) => Math.max(m, x), 0),
      out = [];
    rise.forEach((r, i) => {
      let t = (i * n) / rate;
      if (
        r > 0.1 * peak &&
        r >= (rise[i - 1] || 0) &&
        r >= (rise[i + 1] || 0) &&
        t - (out.at(-1) ?? -1) > 0.11
      )
        out.push(t);
    });
    return out;
  }
  function search(times, taps) {
    const m = taps.length;
    if (m < 3) return [];
    const out = [],
      len = taps.at(-1) - taps[0];
    for (let i = 0; i <= times.length - m; i++) {
      let end = times[i + m - 1],
        span = end - times[i],
        stretch = span / len;
      if (stretch < 0.4 || stretch > 2.5) continue;
      let error = 0;
      for (let j = 1; j < m; j++)
        error += Math.abs(
          Math.log(
            (times[i + j] - times[i + j - 1]) /
              ((taps[j] - taps[j - 1]) * stretch),
          ),
        );
      out.push({
        time: times[i],
        end,
        stretch,
        score: Math.round(100 * Math.exp((-2 * error) / (m - 1))),
      });
    }
    return out
      .sort((a, b) => b.score - a.score)
      .reduce((a, v) => {
        if (a.length < 3 && !a.some((w) => w.end > v.time && v.end > w.time))
          a.push(v);
        return a;
      }, []);
  }
  function demo(rate) {
    let samples = new Float32Array(rate * 14);
    [
      [0.5, 1],
      [2.8, 0.68],
      [5.1, 1.35],
      [8.2, 1.2],
      [11, 0.84],
    ].forEach(([t, k], i) => {
      (i === 1 || i === 3
        ? [0, 0.55, 0.83, 1.2, 1.5]
        : [0, 0.25, 0.5, 1, 1.5]
      ).forEach((v, j) => {
        let start = Math.floor((v * k + t) * rate);
        for (let n = 0; n < rate * 0.28; n++) {
          let u = n / rate;
          samples[start + n] =
            0.65 *
            Math.exp(-20 * u) *
            Math.sin(6.28 * ((j % 2 ? 490 : 210) + i * 39 - 96 * u) * u);
        }
      });
    });
    return samples;
  }
  return { demo, hits, search };
})();
if (typeof module !== "undefined") module.exports = Core;
