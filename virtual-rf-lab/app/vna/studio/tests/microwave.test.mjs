// Run with node --test tests/microwave.test.mjs (no packages needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { microwave as lab, dipolePattern } from '../microwave.js';

function near(a, b, tolerance = 1e-10) {
  assert.ok(Math.abs(a - b) <= tolerance, `${a} ≠ ${b} ± ${tolerance}`);
}
const ratio = dB => 10 ** (dB / 10);
const dB = x => 10 * Math.log10(x);

test('Every sweep endpoint and parameter corner yields a usable reading', () => {
  for (const model of Object.values(lab)) {
    const corners = model.params.reduce((cases, {key, min, max, value}) =>
      cases.flatMap(s => [min, value, max].map(v => ({...s, [key]: v}))), [{}]);
    for (const p of corners) {
      for (let n = 0; n <= 40; n++) {
        const f = model.min + (model.max - model.min) * n / 40;
        const v = model.calc(f, model.power, p);
        if (v.level != null) {
          assert.ok(Number.isFinite(v.level) && v.level >= v.floor);
          assert.ok(v.peaks.every(h => h >= model.min && h <= model.max));
        } else {
          assert.ok(v.zinR >= 0 && Number.isFinite(v.zinX));
          assert.ok(v.s11 <= 0 && v.s11 >= -160 && v.vswr >= 1);
          assert.ok(v.phase === null || Math.abs(v.phase) <= 180);
          near(v.re ** 2 + v.im ** 2, v.reflected);
          if (v.s21 !== null) {
            assert.ok(v.s21 <= 1e-12 && Number.isFinite(v.s21));
            assert.ok(v.reflected + ratio(v.s21) <= 1 + 1e-12);
          }
        }
      }
    }
  }
});

test('Line hovers on the same Smith circle at 50 Ω and transforms 100 Ω at λ/4', () => {
  const at = (length, z0 = 50) => lab.line.calc(1000, -10, {length, z0, load: 100});
  near(at(0).re, 1 / 3);
  near(at(25).im, -1 / 3);
  near(at(50).re, -1 / 3);
  near(at(50).phase, -90);
  near(at(50).zinR, 25);
  near(at(100).zinR, 100);
  near(at(50, Math.sqrt(5000)).s21, 0);
  near(at(50, Math.sqrt(5000)).zinR, 50);
  near(at(50, 70.7).s11, -76.41915, 1e-5);
  near(at(50).delayNs, 0.25);
  for (const z0 of [20, 50, 70.7, 90, 150]) {
    for (let length = 0; length <= 300; length++) {
      const point = at(length, z0);
      near(point.reflected + ratio(point.s21), 1);
    }
  }
});

test('Complex loads include a short, exact match, and physical reactance scaling', () => {
  const at = (r, x, f = 1000) => lab.load.calc(f, 0, {r, x});
  near(at(0, 0).re, -1);
  assert.equal(at(0, 0).vswr, Infinity);
  near(at(0, -50).im, -1);
  near(at(0, 50).im, 1);
  near(at(50, 0).acceptedMW, 1);
  near(at(50, 0).vswr, 1);
  assert.equal(at(50, 0).phase, null);
  assert.equal(at(50, 0).s11, -160);
  near(at(100, 50).re, 0.4);
  near(at(100, 50).im, 0.2);
  near(at(100, 50).reflected, 0.2);
  near(at(100, 50, 2000).zinX, 100);
  near(at(100, -50, 2000).zinX, -25);
  near(at(100, -50, 2000).capacitancePF, 3.1830989, 1e-6);
});

test('RLC bandwidth equals f₀/Q, with exact half-power edges around the geometric center', () => {
  for (const f0 of [1600, 2400, 3200]) {
    for (const q of [5, 20, 100]) {
      for (const loss of [0, 1, 6]) {
        const at = f => lab.resonator.calc(f, -10, {f0, q, loss});
        const peak = at(f0);
        near(peak.s21, -loss);
        near(peak.phase, 0);
        near(peak.upper - peak.lower, f0 / q);
        near(Math.sqrt(peak.lower * peak.upper), f0);
        near(at(peak.lower).phase, 45);
        near(at(peak.upper).phase, -45);
        near(at(peak.lower).s21 + loss, dB(0.5));
        near(at(peak.upper).s21 + loss, dB(0.5));
        const fromLC = 1 / (2 * Math.PI * Math.sqrt(peak.inductanceNH * 1e-9 * peak.capacitancePF * 1e-12));
        near(fromLC / 1e6, f0);
      }
    }
  }
});

test('Induced EMF reproduces the thin half-wave dipole and its radiation pattern', () => {
  const halfWave = 299792.458 / (2 * 2400);
  const at = (length, diameter = 1) => lab.antenna.calc(2400, 0, {length, diameter});
  const p = at(halfWave);
  near(p.zinR, 73.13, 0.01);
  near(p.zinX, 42.54, 0.01);
  near(p.vswr, 2.18, 0.01);
  near(p.directivityDBi, 2.15, 0.01);
  near(p.zinX, at(halfWave, 0.2).zinX);
  near(p.radiatedMW + p.reflected, 1);
  near(dipolePattern(2400, halfWave, 0), 0);
  near(dipolePattern(2400, halfWave, Math.PI / 2), 1);
  assert.ok(Math.abs(at(58.5).zinX) < 0.5);
  assert.ok(at(58.3).s11 < -20);
  assert.ok(at(60).zinX > 0 && at(55).zinX < 0);
  // Independently integrate normalized power over the sphere.
  for (const length of [50, 60, 70]) {
    let integral = 0;
    const dt = Math.PI / 2048;
    for (let i = 0; i < 2048; i++) {
      const t = dt * (i + 0.5);
      integral += dipolePattern(2400, length, t) ** 2 * Math.sin(t) * dt;
    }
    near(at(length).directivityDBi, dB(2 / integral), 1e-8);
  }
});

test('Mixer uses ADE-1+ table anchors, leakage levels and correct sideband positions', () => {
  const nominal = lab.mixer.calc(30, -20);
  assert.deepEqual(nominal.peaks, [30, 230, 100, 130]);
  near(nominal.loss, 5.01495);
  near(nominal.level, -25.01495, 0.00001);
  near(lab.mixer.calc(230, -20).level, nominal.level);
  near(nominal.loLeak, -41.7166);
  near(nominal.rfLeak, -46.32115);
  const anchor = lab.mixer.calc(30, -20, {rf: 110.1, lo: 140.1});
  near(anchor.loss, 5.02);
  near(anchor.rfLeak, -45.7);
  near(lab.mixer.calc(30, -20, {lo: 130.1}).loLeak, 7 - 48.71);
  assert.throws(() => lab.mixer.calc(30, -20, {rf: 200}), RangeError);
});

test('Gaussian analyzer resolves two tones, has the correct −3.01 dB points and 10 dB/decade noise', () => {
  const at = (f, rbw) => lab.spectrum.calc(f, -30, {rbw});
  near(at(925, 1).level, -30, 0.00001);
  near(at(930, 1).level, -36, 0.00001);
  near(at(925.5, 1).level, -30 + dB(0.5), 0.00001);
  near(at(900, 10).floor - at(900, 1).floor, 10);
  near(at(900, 1).floor, -95.7038651, 0.00001);
  near(at(900, 1).bandwidthHz, 1064467.01943, 0.0001);
  assert.ok(at(927.5, 1).level < -90);
  assert.ok(at(927.5, 6).level > -35);
});
