// 50 Ω scalar measurements. All frequency arguments are MHz, powers are dBm,
// and s21 / s11 are 20 log10(|Sij|). Each URL points to the table used below.
// Linear interpolation preserves the datasheet units (including dB and VSWR).
// Missing phase stays null. These magnitudes cannot define a complex S matrix.

const filterData = [
  // SLP-450+, p. 1. MHz, mean insertion loss (dB), return loss (dB)
  [10, .02, 42.4], [80, .06, 33.6], [147.5, .10, 28.3], [217.5, .19, 21],
  [285, .25, 21.4], [355, .46, 16.3], [400, .63, 18], [420, 1.01, 12.8],
  [440, 2.84, 5.2], [545, 26.52, .4], [555, 28.57, .3], [565, 30.55, .3],
  [570, 31.51, .3], [575, 32.52, .3], [580, 33.47, .3], [590, 35.44, .3],
  [620, 40.86, .2], [680, 51.19, .2], [700, 54.79, .1], [720.06, 57.91, .1],
  [750, 62.99, .2], [975, 69.53, .1], [1112.5, 78.46, .1], [1250, 68.87, .1],
  [1387.5, 69.76, .1], [1525, 70.50, .1], [1592.5, 68.09, .1],
  [1662.5, 71.23, .1], [1730, 72.22, .1], [1800, 67.80, .1]
];
const delayData = [
  // Group delay (ns) uses a different frequency grid on the same page.
  [10, 1.96], [80, 2.10], [147.5, 2.16], [217.5, 2.27], [285, 2.60],
  [355, 3.25], [400, 4.26], [410, 4.76], [420, 5.32], [430, 5.87],
  [440, 5.99], [545, 1.52], [550, 1.28], [555, 1.45], [560, 1.42],
  [565, 1.12], [570, .88], [575, 1.20], [580, 1.11], [590, 1.48],
  [600, 1.67], [620, .93], [640, 1.24], [680, .64], [700, .62],
  [720, .59], [750, .58], [975, .56], [1042.5, .53], [1112.5, .52]
];
const padData = [
  // VAT-10A+, p. 2. MHz, attenuation (dB), VSWR
  [10, 9.96, 1.14], [100, 9.98, 1.14], [500, 10.03, 1.14], [900, 10.07, 1.15],
  [1000, 10.08, 1.15], [1400, 10.11, 1.16], [1500, 10.12, 1.16],
  [2000, 10.16, 1.17], [2500, 10.20, 1.18], [2800, 10.21, 1.18],
  [3000, 10.23, 1.18], [4000, 10.28, 1.17], [4500, 10.31, 1.17],
  [5000, 10.33, 1.16], [6000, 10.40, 1.14]
];
const ampData = [
  // ZFL-500LN+, p. 2. 15 V. MHz, gain (dB), input VSWR, OP1dB (dBm), NF (dB)
  [.1, 27.80, 1.22, 7.74, null], [.6, 27.98, 1.05, 7.97, null],
  [5.4, 27.94, 1.03, 8.09, null], [53.3, 28.15, 1.09, 7.94, 2.89],
  [192.4, 28.21, 1.17, 7.72, 3.03], [243.6, 28.12, 1.19, 7.78, 3.04],
  [307.7, 28.10, 1.21, 7.82, 3.03], [371.8, 28.11, 1.23, 7.89, 3],
  [435.9, 28.09, 1.25, 7.88, 2.98], [500, 27.89, 1.26, 8.01, 2.98]
];
const splitData = [
  // ZFSC-2-1+, Rev. D, p. 1. MHz, total S→1 and S→2 losses (dB),
  // sum-port VSWR, output isolation (dB), absolute phase imbalance (deg).
  // The total losses already include the split.
  [20, 3.17, 3.17, 1.02, 38.54, .08], [35, 3.18, 3.19, 1.03, 37.55, .05],
  [80, 3.23, 3.23, 1.05, 35.20, .01], [140, 3.27, 3.28, 1.07, 32.86, .01],
  [170, 3.29, 3.30, 1.09, 31.68, .03], [200, 3.31, 3.32, 1.10, 30.89, .05],
  [225, 3.33, 3.34, 1.11, 30.37, .09], [250, 3.33, 3.35, 1.12, 29.60, .08],
  [290, 3.35, 3.38, 1.14, 28.75, .13], [330, 3.38, 3.41, 1.15, 28.01, .17],
  [370, 3.39, 3.43, 1.17, 27.35, .21], [410, 3.41, 3.46, 1.19, 26.80, .25],
  [450, 3.43, 3.48, 1.21, 26.31, .30], [475, 3.44, 3.50, 1.22, 26.09, .32],
  [500, 3.46, 3.52, 1.23, 25.83, .34]
];

function interpolate(rows, f) {
  let lo = 0, hi = rows.length - 1;
  if (!Number.isFinite(f) || f < rows[lo][0] || f > rows[hi][0]) return null;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (rows[mid][0] <= f) lo = mid;
    else hi = mid;
  }
  const a = rows[lo], b = rows[hi];
  if (f === a[0]) return a;
  if (f === b[0]) return b;
  const t = (f - a[0]) / (b[0] - a[0]);
  return a.map((v, i) => v == null || b[i] == null ? null : v + t * (b[i] - v));
}

const reflectionDb = vswr => 20 * Math.log10((vswr - 1) / (vswr + 1));
const wattsToDbm = watts => 10 * Math.log10(watts * 1000);

function network(info, rows, solve) {
  const min = info.min ?? rows[0][0], max = rows[rows.length - 1][0];
  const params = info.params || [];
  return {
    ...info, min, max, params,
    // The graph can distinguish measured frequency samples from interpolated points.
    anchors: rows.map(row => row[0]).filter(f => f >= min),
    calc(f = info.freq, power = info.power, settings = {}) {
      const overLimit = power > info.maxPower;
      const data = f >= min && f <= max ? interpolate(rows, f) : null;
      const values = params.map(p => Number(settings?.[p.key] ?? p.value));
      const valid = values.every((v, i) =>
        Number.isInteger(v) && v >= params[i].min && v <= params[i].max);
      if (!data || !Number.isFinite(power) || overLimit || !valid) {
        return {s21: null, s11: null, phase: null, pout: null, vswr: null, overLimit, valid: false};
      }
      const result = solve(data, power, ...values);
      return {
        ...result, phase: null, pout: power + result.s21, overLimit, valid: true,
        s11: result.s11 ?? reflectionDb(result.vswr),
        isAnchor: f === data[0] && rows.includes(data)
      };
    }
  };
}

export const networks = {
  filter: network({
    name: 'Low-pass filter', model: 'SLP-450+',
    source: 'Mini-Circuits SLP-450+ · p. 1',
    url: 'https://www.minicircuits.com/pdfs/SLP-450.pdf#page=1',
    limits: '50 Ω. Typical loss and return loss interpolated in dB. The nominal 440 MHz cutoff has 2.84 dB typical loss. The next sample is at 545 MHz, so the exact knee is uncertain. Group delay ends at 1112.5 MHz. Input rating 0.5 W.',
    freq: 400, power: -10, maxPower: wattsToDbm(.5)
  }, filterData, ([f, loss, returnLoss]) => {
    const gamma = 10 ** (-returnLoss / 20);
    return {s21: -loss, s11: -returnLoss, vswr: (1 + gamma) / (1 - gamma),
      delay: interpolate(delayData, f)?.[1] ?? null};
  }),

  pad: network({
    name: 'Fixed attenuator', model: 'VAT-10A+',
    source: 'Mini-Circuits VAT-10A+ · p. 2',
    url: 'https://www.minicircuits.com/pdfs/VAT-10A%2B.pdf#page=2',
    limits: '50 Ω. Typical attenuation and VSWR interpolated from 10 MHz to 6 GHz. Extra loss represents an ideal matched pad after the fixed part. Its loss adds in dB and leaves the input match unchanged. Input rating 1.7 W at 25 °C.',
    freq: 1000, power: 0, maxPower: wattsToDbm(1.7),
    params: [{key: 'extra', label: 'Extra output loss', unit: 'dB', min: 0, max: 30, step: 1, value: 0}]
  }, padData, ([, loss, vswr], power, extra) => ({
    s21: -loss - extra, vswr, fixedLoss: loss, totalLoss: loss + extra
  })),

  amp: network({
    name: 'Low-noise amplifier', model: 'ZFL-500LN+',
    source: 'Mini-Circuits ZFL-500LN+ · p. 2',
    url: 'https://www.minicircuits.com/pages/pdfs/ZFL-500LN.pdf#page=2',
    limits: '15 V, matched 50 Ω. Typical small-signal gain, input VSWR and output P1dB are interpolated. A smooth model estimates the single-tone gain under compression. It omits harmonics and holds VSWR fixed with drive. Noise figure starts at 53.3 MHz. Input limit +5 dBm with a matched load.',
    freq: 200, power: -40, min: 1, maxPower: 5
  }, ampData, ([, gain, vswr, p1out, nf], power) => {
    // Rapp AM/AM with smoothness p = 2 chosen for teaching. Reparameterize
    // around the actual 1 dB point so that gain(P1in) = gain - 1 exactly.
    // In compression, 's21' reports the fundamental output/input ratio.
    const p1in = p1out - gain + 1;
    const compression = 5 * Math.log10(1 + (10 ** .2 - 1) * 10 ** ((power - p1in) / 5));
    return {s21: gain - compression, gain, vswr, p1in, p1out, nf, compression};
  }),

  splitter: network({
    name: 'Two-way splitter', model: 'ZFSC-2-1+',
    source: 'Mini-Circuits ZFSC-2-1+ · Rev. D, p. 1',
    url: 'https://www.minicircuits.com/WebStore/dashboardPdf?model=ZFSC-2-1%2B#page=1',
    limits: 'Drive S and measure output 1 or 2. Both outputs see 50 Ω. Each path includes the ideal 3.01 dB split plus excess loss. Typical data span 20–500 MHz. Isolation is measured between outputs with S matched. Input rating 1 W in splitter mode.',
    freq: 250, power: 0, maxPower: wattsToDbm(1),
    params: [{key: 'port', label: 'Measured output', unit: '', min: 1, max: 2, step: 1, value: 1}]
  }, splitData, ([, a, b, vswr, isolation, phaseImbalance], power, port) => {
    const loss = port === 1 ? a : b;
    return {
      s21: -loss, vswr, isolation, phaseImbalance, imbalance: Math.abs(a - b),
      excessLoss: loss - 10 * Math.log10(2), otherPout: power - (port === 1 ? b : a)
    };
  })
};
