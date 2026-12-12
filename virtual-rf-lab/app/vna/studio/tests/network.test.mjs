import { test } from 'node:test';
import assert from 'node:assert/strict';
import { networks } from '../network.js';

const { filter, amp, pad, splitter } = networks;
const close = (a, b, tolerance = 1e-10) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < tolerance, a + ' should be ' + b);
const linear = dB => 10 ** (dB / 10);

test('SLP-450+ mean transmission and reflection at datasheet frequencies', () => {
  for (const [f, loss, rl] of [[10, .02, 42.4], [400, .63, 18], [440, 2.84, 5.2],
    [580, 33.47, .3], [750, 62.99, .2], [1112.5, 78.46, .1], [1800, 67.8, .1]]) {
    const result = filter.calc(f, -20);
    assert.equal(result.isAnchor, true);
    close(result.s21, -loss);
    close(result.pout, -20 - loss);
    close(result.s11, -rl);
  }
});

test('SLP-450+ delay has its own sampling grid and domain', () => {
  const midpoint = filter.calc(430);
  assert.equal(midpoint.isAnchor, false);
  close(midpoint.s21, -(1.01 + 2.84) / 2);
  close(midpoint.delay, 5.87);
  close(filter.calc(440).delay, 5.99);
  close(filter.calc(1112.5).delay, .52);
  assert.equal(filter.calc(1112.51).delay, null);
});

test('VAT-10A+ transmission, VSWR and independent matched output pad', () => {
  close(pad.calc(10).s21, -9.96);
  close(pad.calc(6000).s21, -10.4);
  const baseline = pad.calc(1000, -10);
  close(baseline.s21, -10.08);
  close(baseline.vswr, 1.15);
  close(baseline.s11, -23.12694401719849);
  for (let extra = 0; extra <= 30; extra++) {
    const current = pad.calc(1000, -10, {extra});
    close(current.s11, baseline.s11);
    close(linear(current.pout - baseline.pout), 10 ** (-extra / 10));
  }
});

test('ZFL-500LN+ 15 V table points, no NF extrapolation', () => {
  for (const [f, gain, vswr, p1out, nf] of [[5.4, 27.94, 1.03, 8.09, null],
    [53.3, 28.15, 1.09, 7.94, 2.89], [192.4, 28.21, 1.17, 7.72, 3.03],
    [243.6, 28.12, 1.19, 7.78, 3.04], [500, 27.89, 1.26, 8.01, 2.98]]) {
    const result = amp.calc(f, -90);
    close(result.gain, gain);
    close(result.s21, gain);
    close(result.vswr, vswr);
    close(result.p1out, p1out);
    assert.equal(result.nf, nf);
  }
  assert.equal(amp.calc(53.2999).nf, null);
});

test('Soft compression reproduces output P1dB and monotonic saturation', () => {
  for (const f of [amp.min, ...amp.anchors, 50, 175, 200, 479.5]) {
    const { gain, p1out, p1in } = amp.calc(f);
    const atKnee = amp.calc(f, p1in);
    close(p1in, p1out - gain + 1);
    close(atKnee.pout, p1out);
    close(atKnee.s21, gain - 1);
    close(atKnee.compression, 1);
    let previous = amp.calc(f, -61);
    for (let p = -60; p <= amp.maxPower; p += .25) {
      const current = amp.calc(f, p);
      assert.ok(current.s21 <= previous.s21 && current.pout >= previous.pout);
      assert.ok(current.pout <= p + gain);
      previous = current;
    }
    assert.ok(previous.pout - amp.calc(f, amp.maxPower - 1).pout < .01);
  }
});

test('ZFSC-2-1+ measured and terminated branches exchange roles', () => {
  const one = splitter.calc(250, 0, {port: 1});
  const two = splitter.calc(250, 0, {port: 2});
  close(one.pout, -3.33);
  close(two.pout, -3.35);
  close(one.otherPout, two.pout);
  close(two.otherPout, one.pout);
  close(one.excessLoss, 3.33 - 10 * Math.log10(2));
  close(one.vswr, 1.12);
  close(one.isolation, 29.6);
  close(one.imbalance, .02);
  close(one.phaseImbalance, .08);
  assert.equal(two.phase, null);
});

test('Dense sweeps respect passive power conservation, VSWR and output units', () => {
  for (const d of Object.values(networks)) {
    for (let i = 0; i <= 4096; i++) {
      const f = d.min + (d.max - d.min) * i / 4096;
      const r = d.calc(f, -12);
      assert.ok(r.valid);
      assert.equal(r.phase, null);
      close(r.pout, r.s21 - 12);
      assert.ok(r.vswr >= 1 && r.s11 <= 0);
      close(linear(r.s11), ((r.vswr - 1) / (r.vswr + 1)) ** 2);
      if (d === amp) continue;
      const other = d === splitter ? linear(r.otherPout + 12) : 0;
      const accounted = linear(r.s21) + linear(r.s11) + other;
      assert.ok(accounted >= 0 && accounted <= 1 + 1e-12, d.model + ' at ' + f);
    }
  }
});

test('No extrapolated data or plausible readings on invalid input', () => {
  for (const d of Object.values(networks)) {
    for (const f of [d.min, d.max]) assert.ok(d.calc(f, d.maxPower).valid);
    for (const f of [d.min - .01, d.max + .01, NaN, Infinity, null]) {
      const r = d.calc(f);
      assert.equal(r.valid, false);
      assert.equal(r.s11, null);
      assert.equal(r.s21, null);
      assert.equal(r.pout, null);
    }
    assert.ok(d.calc(d.freq, d.maxPower + .01).overLimit);
    assert.equal(d.calc(d.freq, NaN).pout, null);
  }
  assert.equal(splitter.calc(200, 0, {port: 3}).s21, null);
  assert.equal(pad.calc(200, 0, {extra: -1}).s21, null);
});
