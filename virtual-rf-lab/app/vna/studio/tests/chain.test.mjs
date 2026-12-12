import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcChain } from '../chain.js';

const close = (a, b, tolerance = 1e-9) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < tolerance, a + ' should be ' + b);
const chain = (...types) => types.map(type => ({type}));
const linear = x => 10 ** (x / 10);
const db = x => 10 * Math.log10(x);

test('No components is a direct match with unity gain and noise factor', () => {
  const r = calcChain([], 200, -30);
  assert.equal(r.pout, -30);
  assert.equal(r.nf, 0);
  assert.equal(r.gain, 0);
  assert.equal(r.error, null);
});

test('LMR-240 formula reproduces manufacturer dB per 100 ft to tabulation precision', () => {
  for (const [f, loss] of [[30,1.3], [50,1.7], [150,3], [220,3.7], [450,5.3], [900,7.6], [1500,9.9]]) {
    const r = calcChain([{type:'cable', meters:30.48}], f, 0);
    close(r.gain, -loss, .051);
    close(r.nf, -r.gain);
  }
});

test('Changing length changes attenuation proportionally', () => {
  const single = calcChain([{type:'cable', meters:5}], 440, -40);
  const double = calcChain([{type:'cable', meters:10}], 440, -40);
  close(single.gain * 2, double.gain);
  assert.equal(calcChain([{type:'cable', meters:-1}], 440, -40).error.issue, 'range');
});

test('Passive losses add in dB at 290 K, including the terminated splitter path', () => {
  const r = calcChain(chain('filter', 'pad', 'splitter'), 200, -55);
  const attenuation = .1675 + 9.9925 + 3.31;
  close(r.nf, attenuation);
  close(r.pout, -55 - attenuation);
  close(r.gain, -attenuation);
  close(r.results[1].pin, r.results[0].pout);
  close(r.results[2].pin, r.results[1].pout);
});

test('Friis uses linear factors and small-signal gains without commutation', () => {
  const front = calcChain(chain('amp','pad','splitter'), 200, -50);
  const rear = calcChain(chain('pad','amp','splitter'), 200, -50);
  const ampNF = 3.031484375;
  const ampG = linear(28.196640625);
  const padLoss = linear(9.9925);
  const splitLoss = linear(3.31);
  close(front.nf, db(linear(ampNF) + (padLoss * splitLoss - 1) / ampG));
  close(rear.nf, db(padLoss * (linear(ampNF) + (splitLoss - 1) / ampG)));
  close(front.pout, rear.pout, .00001);
  assert.ok(rear.nf - front.nf > 9.9);
});

test('Compression suppresses Friis while propagating compressed tone power', () => {
  const r = calcChain(chain('amp', 'splitter'), 192.4, 7.72 - 28.21 + 1);
  assert.equal(r.nf, null);
  assert.equal(r.results[0].nf, null);
  assert.equal(r.error.issue, 'compression');
  assert.equal(r.error.index, 0);
  close(r.results[0].compression, 1);
  close(r.results[1].pin, 7.72);
  assert.ok(r.pout > 4 && r.pout < 5);
});

test('Overdriven or out-of-band devices stop downstream calculation', () => {
  const r = calcChain(chain('amp','amp','filter'), 200, -15);
  assert.deepEqual(r.error, {index:1, issue:'drive'});
  assert.ok(r.results[1].pin > 5);
  assert.equal(r.results[2].issue, 'upstream');
  assert.equal(r.nf, null);
  assert.equal(r.pout, null);
  assert.equal(r.gain, null);
  const badFreq = calcChain(chain('pad','amp'), 501, -50);
  assert.deepEqual(badFreq.error, {index:1, issue:'range'});
  assert.equal(badFreq.pout, null);
  const noNF = calcChain(chain('amp'), 25, -50);
  assert.equal(noNF.error.issue, 'missingNF');
  assert.equal(noNF.nf, null);
  assert.ok(Number.isFinite(noNF.pout));
  assert.throws(() => calcChain(chain('unknown'), 200, -30), RangeError);
  assert.throws(() => calcChain(chain('filter'), NaN, -30), RangeError);
});

test('Every selectable three-stage combination remains finite or explicitly invalidated', () => {
  const all = ['pad','amp','filter','splitter','cable'];
  for (const a of all) for (const b of all) for (const c of all)
    for (const freq of [60,200,440,500]) for (const pin of [-90,-50,-25,-15,0]) {
      const r = calcChain(chain(a,b,c), freq, pin);
      assert.equal(Number.isFinite(r.nf), !r.error);
      if (r.error?.issue === 'drive') assert.equal(r.pout, null);
      else {
        assert.ok(Number.isFinite(r.pout));
        close(pin + r.gain, r.pout);
      }
    }
});
