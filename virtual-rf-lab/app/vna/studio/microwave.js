// Frequency in MHz, lengths in mm, power in dBm. Positive jX is inductive.
// All reference planes are at the device connectors. No test cable loss.
const pi = Math.PI, Z = 50, euler = 0.5772156649015329;
const c = 299792.458; // mm / microsecond
const degrees = x => x * 180 / pi;
const db = ratio => 10 * Math.log10(ratio);
const mw = dBm => 10 ** (dBm / 10);
const param = (key, label, unit, min, max, value, step = 1) =>
  ({ key, label, unit, min, max, step, value });

// S11 is 20 log10 |Γ|. The floor belongs to the readout, never to the physics.
function port(r, x) {
  const denominator = (r + Z) ** 2 + x ** 2;
  const re = (r * r + x * x - Z * Z) / denominator;
  const im = 2 * Z * x / denominator;
  const rho = r === 0 ? 1 : Math.min(1, Math.hypot(re, im));
  return {
    re, im, zinR: r, zinX: x, reflected: rho ** 2,
    vswr: rho === 1 ? Infinity : (1 + rho) / (1 - rho),
    s11: 20 * Math.log10(Math.max(1e-8, rho)),
    s21: null, phase: rho < 1e-12 ? null : degrees(Math.atan2(im, re))
  };
}

const text = 'https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/';
const steer = text + 'Fundamentals_of_Microwave_and_RF_Design_(Steer)/03%3A_Transmission_Lines/';

const line = {
  name: 'Transmission line', model: 'Quarter-wave transformer',
  source: 'M. Steer · Lossless lines, §3.4.6',
  url: steer + '3.04%3A_Special_Cases_of_Lossless_Terminated_Lines',
  limits: 'Ideal, lossless line. Wave speed is 200 mm/ns. Port 1 uses 50 Ω. Port 2 uses the chosen load as its reference, so |S21|² is the fraction of incident power reaching that load.',
  min: 100, max: 2100, freq: 1000, power: -10,
  params: [
    param('length', 'Line length', 'mm', 0, 300, 50),
    param('z0', 'Line impedance', 'Ω', 20, 150, 50, 0.1),
    param('load', 'Load resistance', 'Ω', 10, 250, 100)
  ],
  calc(f, power, { length = 50, z0 = 50, load = 100 } = {}) {
    const wavelength = 200000 / f;
    const angle = 2 * pi * length / wavelength;
    const s = Math.sin(angle), k = Math.cos(angle);
    // Use the ABCD matrix directly to stay finite at 90° and 270°.
    const d = k * k + (load / z0 * s) ** 2;
    const r = load / d, x = (z0 - load ** 2 / z0) * s * k / d;
    const dr = (Z + load) * k, di = (z0 + Z * load / z0) * s;
    const t2 = Math.min(1, 4 * Z * load / (dr * dr + di * di));
    return { ...port(r, x), s21: db(t2), phase: -degrees(Math.atan2(di, dr)),
      wavelength, electricalLength: degrees(angle), delayNs: length / 200,
      delivered: power + db(t2) };
  }
};

const load = {
  name: 'Complex load', model: 'Series R + jX',
  source: 'M. Steer · Reflection coefficient, §3.3.3',
  url: steer + '3.03%3A_The_Lossless_Terminated_Line',
  limits: 'X is specified at 1 GHz. Positive X represents a series inductor and rises with frequency. Negative X represents a series capacitor and shrinks in magnitude as frequency rises. S11 bottoms out at −160 dB on the display.',
  min: 100, max: 2000, freq: 1000, power: -10,
  params: [
    param('r', 'Resistance', 'Ω', 0, 250, 100),
    param('x', 'Reactance at 1 GHz', 'Ω', -150, 150, 50)
  ],
  calc(f, power, { r = 100, x = 50 } = {}) {
    const p = port(r, x * (x < 0 ? 1000 / f : f / 1000));
    return { ...p, acceptedMW: mw(power) * (1 - p.reflected),
      inductanceNH: x > 0 ? x / (2 * pi) : null,
      capacitancePF: x < 0 ? -1000 / (2 * pi * x) : null };
  }
};

const resonator = {
  name: 'LC resonator', model: 'Series RLC band-pass',
  source: 'J. Fiore · Series resonance, §8.2',
  url: text + 'AC_Electrical_Circuit_Analysis%253A_A_Practical_Approach_(Fiore)/08%253A_Resonance/8.2%253A_Series_Resonance',
  limits: 'Equivalent series RLC between two 50 Ω ports. Loaded Q includes both ports. Peak loss sets R. Adjusting Q or peak loss retunes L and C to hold the selected resonance. No parasitics.',
  min: 1000, max: 4000, freq: 2400, power: -10,
  params: [
    param('f0', 'Resonance', 'MHz', 1600, 3200, 2400),
    param('q', 'Loaded Q', '', 5, 100, 20),
    param('loss', 'Peak loss', 'dB', 0, 6, 1, 0.1)
  ],
  calc(f, power, { f0 = 2400, q = 20, loss = 1 } = {}) {
    // S21 = 2Z / (2Z + R + j(ωL - 1/ωC)). Q = ω₀L / (2Z + R).
    const total = 2 * Z * 10 ** (loss / 20);
    const x = q * total * (f / f0 - f0 / f);
    const width = f0 / q, mid = Math.hypot(f0, width / 2);
    const s21 = 20 * Math.log10(2 * Z / Math.hypot(total, x));
    return { ...port(total - Z, x), s21, phase: -degrees(Math.atan2(x, total)),
      bandwidth: width, lower: mid - width / 2, upper: mid + width / 2,
      seriesR: total - 2 * Z, inductanceNH: 1e3 * q * total / (2 * pi * f0),
      capacitancePF: 1e6 / (2 * pi * f0 * q * total), delivered: power + s21 };
  }
};

// Si and Ci power series, valid over this model's 0 < x ≤ 8.81.
function integrals(x) {
  let si = 0, ci = euler + Math.log(x), term = 1;
  for (let n = 1; n <= 56; n++) {
    term *= (n % 2 ? x : -x) / n;
    if (n % 2) si += term / n;
    else ci += term / n;
    if (Math.abs(term) < 1e-16) break;
  }
  return [si, ci];
}

// Normalized far-field amplitude for an angle from the dipole axis.
export function dipolePattern(f, length, theta) {
  const u = pi * length * f / c;
  if (Math.abs(Math.sin(theta)) < 1e-9) return 0;
  return Math.abs((Math.cos(u * Math.cos(theta)) - Math.cos(u)) /
    ((1 - Math.cos(u)) * Math.sin(theta)));
}

const antenna = {
  name: 'Dipole antenna', model: 'Center-fed thin wire',
  source: 'NBSIR 88-3084 · Appendix, Eqs. A.4–A.6',
  url: 'https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nbsir88-3084.pdf#page=23',
  limits: 'Induced-EMF approximation with sinusoidal current on a thin, perfectly conducting dipole in free space. Most reliable near half a wavelength. Feed gap, balun, surroundings and wire loss are omitted.',
  min: 1800, max: 3000, freq: 2400, power: -10,
  params: [
    param('length', 'Tip-to-tip length', 'mm', 50, 70, 60, 0.1),
    param('diameter', 'Wire diameter', 'mm', 0.2, 2, 1, 0.1)
  ],
  calc(f, power, { length = 60, diameter = 1 } = {}) {
    // Balanis, Antenna Theory, 4th ed., §4.5. Divide impedances at
    // current maximum by sin²(kL/2) to refer them to the actual feed.
    const wavelength = c / f, a = diameter / 2;
    const b = 2 * pi * length / wavelength;
    const [si, ci] = integrals(b), [si2, ci2] = integrals(2 * b);
    const ciWire = integrals(2 * b * (a / length) ** 2)[1];
    const s = Math.sin(b), k = Math.cos(b), h = Math.sin(b / 2) ** 2;
    // Free-space impedance approximated by 120π Ω as in the reference.
    const r = 60 / h * (euler + Math.log(b) - ci + s / 2 * (si2 - 2 * si)
      + k / 2 * (euler + Math.log(b / 2) + ci2 - 2 * ci));
    const x = 30 / h * (2 * si + k * (2 * si - si2) - s * (2 * ci - ci2 - ciWire));
    const p = port(r, x);
    // D = 4π Umax / Prad with Prad = |Imax|² Rrad / 2.
    const directivity = 120 * (1 - Math.cos(b / 2)) ** 2 / (r * h);
    return { ...p, wavelength, directivityDBi: db(directivity),
      realizedGainDBi: db(directivity * (1 - p.reflected)),
      radiatedMW: mw(power) * (1 - p.reflected) };
  }
};

// Power-averaging analyzer. The Gaussian *power* transfer is half at
// ±RBW/2. Integrating that response gives the equivalent noise bandwidth.
const ENBW = Math.sqrt(pi / (4 * Math.LN2));
const noiseDensityMW = 1.380649e-23 * 290 * 1e3 * mw(18);
function analyze(f, rbw, peaks, levels) {
  const bandwidthHz = rbw * 1e6 * ENBW;
  const noise = noiseDensityMW * bandwidthHz;
  let total = noise;
  for (let i = 0; i < peaks.length; i++) {
    const offset = (f - peaks[i]) / rbw;
    total += mw(levels[i]) * Math.exp(-4 * Math.LN2 * offset * offset);
  }
  return { level: db(total), floor: db(noise), peaks, levels, bandwidthHz,
    s11: null, s21: null, phase: null };
}

// Mini-Circuits ADE-1+, typical data rev. X2, pp. 1, 3. LO drive +7 dBm.
// Table pairs are MHz and dB. Interpolation is linear in dB.
const conversion = [[70.1, 4.99], [90.1, 5.01], [110.1, 5.02], [130.1, 5.05]];
const rfIsolation = [[70.1, 28.69], [90.1, 26.93], [110.1, 25.70], [130.1, 24.60]];
const loIsolation = [[110.1, 50.03], [130.1, 48.71], [150.1, 47.41], [190.1, 45.30]];
function interpolate(table, f) {
  if (f < table[0][0] || f > table[table.length - 1][0]) {
    throw new RangeError('Outside the ADE-1+ teaching data range.');
  }
  const i = table.findIndex(point => point[0] >= f);
  if (i === 0) return table[0][1];
  const [x1, y1] = table[i - 1], [x2, y2] = table[i];
  return y1 + (y2 - y1) * (f - x1) / (x2 - x1);
}

const mixer = {
  name: 'Frequency mixer', model: 'Mini-Circuits ADE-1+',
  source: 'ADE-1+ · Typical data, pp. 1 and 3',
  url: 'https://www.minicircuits.com/pages/s-params/ADE-1%2B_VIEW.pdf',
  limits: 'LO drive +7 dBm. Conversion loss and RF leakage use typical 30 MHz IF data. Other IFs and equal sum power are approximations. Includes LO leakage and the lab’s Gaussian receiver. Use RF ≤ −10 dBm. No compression or higher products.',
  min: 0, max: 300, freq: 30, power: -20, powerMax: -10,
  params: [
    param('rf', 'RF tone', 'MHz', 80, 120, 100),
    param('lo', 'Local oscillator', 'MHz', 125, 165, 130),
    param('rbw', 'Resolution BW', 'MHz', 1, 8, 3)
  ],
  calc(f, power, { rf = 100, lo = 130, rbw = 3 } = {}) {
    const difference = Math.abs(lo - rf), sum = lo + rf;
    const loss = interpolate(conversion, rf);
    const loLeak = 7 - interpolate(loIsolation, lo);
    const rfLeak = power - interpolate(rfIsolation, rf);
    const reading = analyze(f, rbw, [difference, sum, rf, lo],
      [power - loss, power - loss, rfLeak, loLeak]);
    return { ...reading, difference, sum, loss, loLeak, rfLeak };
  }
};

const spectrum = {
  name: 'Spectrum analyzer', model: 'Two-tone receiver',
  source: 'Keysight · Resolution bandwidth',
  url: 'https://helpfiles.keysight.com/csg/89600B/Webhelp/Subsystems/gui/content/rbw_about_rbw.htm',
  limits: 'Two CW tones, second tone 6 dB below the first. Gaussian half-power bandwidth with mean-power averaging. Noise assumes 290 K and an illustrative 18 dB receiver noise figure. No phase noise, random trace jitter or detector bias.',
  min: 900, max: 960, freq: 925, power: -30,
  params: [
    param('rf', 'First tone', 'MHz', 910, 930, 925),
    param('spacing', 'Tone spacing', 'MHz', 1, 15, 5),
    param('rbw', 'Resolution BW', 'MHz', 1, 10, 6)
  ],
  calc(f, power, { rf = 925, spacing = 5, rbw = 6 } = {}) {
    return analyze(f, rbw, [rf, rf + spacing], [power, power - 6]);
  }
};

export const microwave = { line, load, resonator, antenna, mixer, spectrum };
