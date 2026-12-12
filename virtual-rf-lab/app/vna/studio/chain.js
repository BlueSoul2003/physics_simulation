import { networks } from './network.js';

const cableUrl = 'https://timesmicrowave.com/wp-content/uploads/2022/06/lmr-240-datasheet.pdf#page=2';
const friisUrl = 'https://www.analog.com/en/resources/analog-dialogue/articles/rf-signal-chain-discourse.html';
const kinds = ['cable', 'amp', 'pad', 'filter', 'splitter'];
const maxStages = 6;
const compressionLimit = 0.1; // Teaching criterion for hiding small-signal estimates, in dB.

function cable(f, power, meters = 10) {
  // LMR-240 data sheet p. 2, typical loss at 25 °C in dB/100 ft.
  if (f < 30 || f > 8000 || !Number.isFinite(meters) || meters < 0 || meters > 100)
    return {valid: false};
  const s21 = -(.242080 * Math.sqrt(f) + .000330 * f) * meters / 30.48;
  return {s21, pout: power + s21, valid: true};
}

// stages = [{type:'cable', meters:10}, {type:'amp'}, ...] in signal order.
// Use the fundamental for the tone power and small-signal power gains for Friis.
// At 290 K each passive stage is modeled as an equivalent matched attenuator.
// The unused output of the splitter sees a 290 K matched termination.
export function calcChain(stages, fMHz, pinDbm) {
  if (!(Number.isFinite(fMHz) && fMHz > 0 && Number.isFinite(pinDbm)))
    throw new RangeError('Expected positive frequency and finite input power');
  const results = [];
  let pout = pinDbm, priorGain = 1, noiseFactor = 1, error = null;
  for (const {type, meters} of stages) {
    if (!kinds.includes(type)) throw new RangeError('Unknown stage');
    if (pout === null) {
      results.push({type, pin: null, pout: null, gain: null, nf: null, issue: 'upstream'});
      continue;
    }
    const r = type === 'cable' ? cable(fMHz, pout, meters) : networks[type].calc(fMHz, pout);
    if (!r.valid) {
      const issue = r.overLimit ? 'drive' : 'range';
      error = {issue, index: results.length};
      results.push({type, pin: pout, pout: null, gain: null, nf: null, issue});
      pout = null;
      continue;
    }
    const gain = r.s21, compression = r.compression ?? 0;
    const issue = compression >= compressionLimit ? 'compression'
      : type === 'amp' && r.nf == null ? 'missingNF' : null;
    const nf = type === 'amp' ? (issue ? null : r.nf) : -gain;
    if (issue && !error) error = {issue, index: results.length};
    if (!error) {
      noiseFactor += (10 ** (nf / 10) - 1) / priorGain;
      priorGain *= 10 ** ((r.gain ?? gain) / 10);
    }
    results.push({type, pin: pout, pout: r.pout, gain, nf, compression, issue,
      p1in: r.p1in ?? null});
    pout = r.pout;
  }
  return {results, pout, gain: pout == null ? null : pout - pinDbm,
    nf: error ? null : 10 * Math.log10(noiseFactor), error};
}

const css = `
.chainLab{--mint:#53e3cf;--soft:#97adbe;--line:#304352;--hot:#ffae63;--mono:ui-monospace,SFMono-Regular,Menlo,monospace;container-type:inline-size;line-height:1.45;font-size:13px;color:#f0f6fc;background:#101a24;text-align:left}
.chainLab *{box-sizing:border-box}
.chainLab button{font-family:inherit;font-weight:500;font-size:12px;line-height:1.25;color:#f0f6fc;background:#1c2a36;border-radius:7px;border:1px solid var(--line);padding:7px 10px;min-height:32px;cursor:pointer;touch-action:manipulation;display:inline-flex;align-items:center;justify-content:center;gap:5px}
.chainLab button:disabled{cursor:default;opacity:.4}
.chainLab button:hover:enabled{border-color:var(--mint);color:var(--mint)}
.chainLab button:focus-visible,.chainLab input:focus-visible,.chainLab summary:focus-visible{outline:2px solid var(--mint);outline-offset:2px}
.chainLab .clFlex{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.chainLab .clFlex b{margin-right:4px}
.chainLab .clControl{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin:16px 0 10px}
.chainLab label{display:flex;align-items:center;justify-content:space-between;gap:6px 8px;flex-wrap:wrap;color:var(--soft);min-width:0;font-size:13px}
.chainLab output{font:600 13px var(--mono);color:#f0f6fc;padding:0;background:none;white-space:nowrap}
.chainLab input[type=range]{min-width:0;display:block;margin:0;accent-color:var(--mint);width:100%;height:18px;cursor:pointer}
.chainLab .clStats{display:grid;grid-template-columns:repeat(3,1fr);padding:12px 0;border-bottom:1px solid var(--line);border-top:1px solid var(--line);gap:6px}
.chainLab .clStats div{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:5px;min-width:0;color:var(--soft);font-size:12px}
.chainLab .clStats strong{font:600 clamp(14px,3.3cqw,22px) var(--mono);color:var(--mint);letter-spacing:-.045em}
.chainLab .clStats span{width:100%;margin:0 0 3px}
.chainLab .clCaption{font-size:12px;color:var(--soft);margin:10px 0 0}
.chainLab .clPlot{font:11px var(--mono);color:var(--soft);padding:12px 17px 26px 42px}
.chainLab .clGraph{position:relative;height:82px;overflow:visible}
.chainLab .clAxis{position:absolute;left:0;right:0;height:0;border-top:1px dashed var(--line)}
.chainLab .clAxis span{position:absolute;right:calc(100% + 6px);transform:translateY(-50%)}
.chainLab .clPlot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.chainLab .clDot{position:absolute;width:9px;height:9px;border-radius:50%;background:var(--mint);border:2px solid #101a24;transform:translate(-50%,-50%)}
.chainLab .clTick{position:absolute;bottom:-20px;transform:translateX(-50%);white-space:nowrap}
.chainLab .clPrompt{padding:9px 12px;border-left:2px solid var(--mint);background:#142631;font-size:13px;color:#c3d6e0;line-height:1.45;margin:6px 0}
.chainLab .clAlert{color:var(--hot);background:#2a231f;border-color:var(--hot)}
.chainLab .clStage{display:grid;grid-template-columns:20px minmax(108px,1.5fr) 1fr 1fr 1.1fr auto;align-items:center;gap:10px;border-bottom:1px solid var(--line);padding:10px 0}
.chainLab .clStage b{font-size:13px;font-weight:600}
.chainLab .clStage small{display:block;color:var(--soft);font-size:12px;line-height:1.4}
.chainLab .clNo{font:12px var(--mono);color:var(--soft)}
.chainLab .clButtons{display:flex;align-items:center;gap:4px;justify-content:flex-end}
.chainLab .clButtons button{width:32px;height:32px;padding:0}
.chainLab .clButtons svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.6}
.chainLab .clStage label{grid-column:2/-1;flex-wrap:nowrap;min-width:0;white-space:nowrap;font-size:12px}
.chainLab .clStage input{flex:1}
.chainLab .clStage output{min-width:44px;text-align:right}
.chainLab .clNum{font:13px var(--mono);white-space:nowrap;display:block;padding-top:3px}
.chainLab .clWarn,.chainLab .clStage .clWarn{color:var(--hot)}
.chainLab .clStage .clWarn{grid-column:2/-1;font-size:12px}
.chainLab .clAdd{margin-top:12px}
.chainLab .clAdd span{color:var(--mint)}
.chainLab details{border-top:1px solid var(--line);margin-top:15px;padding-top:12px;color:var(--soft)}
.chainLab summary{cursor:pointer;color:#f0f6fc;font-size:13px}
.chainLab p{font-size:13px;margin:9px 0;color:inherit;line-height:1.55}
.chainLab a{color:var(--mint);text-decoration:underline;text-underline-offset:3px;font-size:12px}
.chainLab .clFormula{font:13px var(--mono);color:#f0f6fc;line-height:1.5}
@container(max-width:560px){
  .chainLab .clStage{grid-template-columns:20px repeat(3,1fr);gap:7px 3px}
  .chainLab .clStage .clName{grid-column:2/4}
  .chainLab .clStage .clButtons{grid-row:1;grid-column:4}
  .chainLab .clStage .clGain{grid-column:2}
  .chainLab .clNum{font-size:12px}
  .chainLab .clStats div{flex-direction:column}
  .chainLab .clControl{gap:10px}
}
@container(max-width:350px){
  .chainLab .clControl{grid-template-columns:1fr}
  .chainLab .clStage{grid-template-columns:16px 1fr 1fr auto}
  .chainLab .clButtons{gap:2px}
  .chainLab .clStage .clButtons button{width:30px}
  .chainLab .clFlex b{width:100%}
  .chainLab .clStats div{font-size:11px}
}
`;

function format(x, digits = 2) {
  return x == null ? '—' : x.toFixed(digits).replace('-', '−');
}

function strip({results}, power, input) {
  // Aligned HTML labels avoid stretching type on narrow displays.
  const levels = [power, ...results.map(stage => stage.pout)];
  const data = levels.filter(Number.isFinite);
  const low = 10 * Math.floor((Math.min(...data) - 3) / 10);
  const high = 10 * Math.ceil((Math.max(...data) + 3) / 10);
  const x = i => levels.length === 1 ? 50 : i / (levels.length - 1) * 100;
  const y = level => 100 * (high - level) / (high - low);
  const points = data.map((value, i) => `${x(i)},${y(value)}`).join(' ');
  return `<div class="clGraph" aria-hidden="true">
    ${[high, (high + low) / 2, low].map(level =>
      `<div class="clAxis" style="top:${y(level)}%"><span>${level}</span></div>`).join('')}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline points="${points}" vector-effect="non-scaling-stroke" stroke="#53e3cf" stroke-width="2" fill="none"/>
    </svg>
    ${levels.map((level, i) => {
      const warn = i && results[i - 1].issue && level !== null;
      return `<span class="clTick" style="left:${x(i)}%">${i || input}</span>
        ${level == null ? '' : `<span class="clDot" title="${format(level)} dBm" style="left:${x(i)}%;top:${y(level)}%;${warn ? 'background:var(--hot)' : ''}"></span>`}`;
    }).join('')}
  </div>`;
}

export function mountChain(container, zh = false) {
  const t = (en, tw) => zh ? tw : en;
  const names = {
    amp: t('Amplifier', '放大器'), pad: t('Attenuator', '衰減器'), cable: t('Cable', '同軸線'),
    filter: t('Low-pass filter', '低通濾波器'), splitter: t('Splitter', '功率分配器')
  };
  const presets = [
    {label: t('Pad first', '先衰減'), power: -50, types: ['pad', 'amp', 'splitter']},
    {label: t('Amplifier first', '先放大'), power: -50, types: ['amp', 'pad', 'splitter']},
    {label: t('Compression', '增益壓縮'), power: -15, types: ['amp', 'filter', 'cable']}
  ];
  let stages, freq, power;
  const makeStage = type => ({type, meters: 10});
  const labels = [t('Output power', '輸出功率'), t('Net gain', '總增益'), t('Noise figure', '雜訊指數')];
  const source = (url, name) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`;
  const control = (key, label, min, max) =>
    `<label>${label}<output></output><input type="range" aria-label="${label}" data-cl="${key}" min="${min}" max="${max}" step="1"></label>`;
  container.innerHTML = `<div class="chainLab">
    <style>${css}</style>
    <div class="clFlex"><b>${t('Try a setup', '實驗範例')}</b>
      ${presets.map((p,i) => `<button type="button" data-example="${i}">${p.label}</button>`).join('')}
    </div>
    <div class="clControl">
      ${control('freq', t('Frequency', '頻率'), 60, 500)}
      ${control('power', t('Input power', '輸入功率'), -90, 0)}
    </div>
    <div class="clStats" aria-live="polite" aria-atomic="true">${labels.map((label,i) =>
      `<div><span>${label}</span><strong></strong>${i === 0 ? 'dBm' : 'dB'}</div>`).join('')}
    </div>
    <div class="clCaption">${t('Signal power by stage','各級訊號功率')} · dBm</div>
    <div class="clPlot"></div>
    <div class="clPrompt" role="status"></div>
    <div class="clList"></div>
    <div class="clFlex clAdd"><b></b>${kinds.map(k =>
      `<button type="button" data-append="${k}"><span aria-hidden="true">+</span>${names[k]}</button>`).join('')}
    </div>
    <details>
      <summary>${t('How it works & datasheets','計算方式與資料表')}</summary>
      <p>${t('Read the plot from the input to each numbered output in dBm. Gain is the change in signal power in dB. Noise figure (NF) is the loss of signal-to-noise ratio. A lower NF helps preserve faint signals.',
        '圖表顯示輸入與各編號級的輸出功率（dBm）。增益是訊號功率的變化量（dB）。雜訊指數（NF）表示訊噪比下降的幅度，數值越小，越能保留微弱訊號。')}</p>
      <div class="clFormula">F = F₁ + (F₂ − 1)/G₁ + (F₃ − 1)/(G₁G₂) + …<br>NF = 10 log₁₀ F</div>
      <p>${t('Friis uses linear power gains G and noise factors F. We use small-signal gain and hide the total NF once any amplifier loses 0.1 dB of gain. This is a teaching threshold. The single-tone compression model is fitted to each typical 1 dB point.',
        'Friis 公式使用線性功率增益 G 和雜訊因數 F。計算採用小訊號增益，任一放大器的增益壓縮達到 0.1 dB 時便隱藏總雜訊指數。這是教學用門檻。單音壓縮模型依各頻率的典型 1 dB 壓縮點擬合。')}</p>
      <p>${t('Assume matched 50 Ω stages and 290 K terminations. Ignore reflections. Treat passive loss as NF in dB. The splitter uses output 1 and terminates output 2. Frequency stays inside the common data range. Cable attenuation uses the 25 °C nominal fit without temperature correction.',
        '假設各級為 50 Ω 匹配，終端溫度 290 K，忽略反射。被動元件的損耗等於其雜訊指數（dB）。分配器使用輸出 1，輸出 2 接匹配負載。頻率限於各元件資料的共同範圍。同軸線採用 25 °C 的典型衰減公式，未另作溫度修正。')}</p>
      <div class="clFlex">
        ${source(friisUrl, t('Analog Devices · Friis','Analog Devices · Friis 公式'))}
        ${source(cableUrl, 'LMR-240')}
        ${Object.values(networks).map(d => source(d.url, d.model)).join(' ')}
      </div>
    </details>
  </div>`;
  const root = container.querySelector('.chainLab');
  const q = selector => root.querySelector(selector);
  const fSlider = q('[data-cl=freq]'), pSlider = q('[data-cl=power]');

  function useExample(index) {
    const ex = presets[index];
    stages = ex.types.map(makeStage);
    fSlider.value = freq = 200;
    pSlider.value = power = ex.power;
    layout();
  }

  function layout() {
    const actions = [
      ['up', t('Move earlier', '向前移動'), 'M5 12l5-5 5 5'],
      ['down', t('Move later', '向後移動'), 'M5 8l5 5 5-5'],
      ['remove', t('Remove', '移除'), 'M5 5l10 10M5 15L15 5']
    ];
    q('.clList').innerHTML = stages.map(({type, meters}, i) =>
      `<div class="clStage" data-stage="${i}">
        <span class="clNo">${i + 1}</span>
        <div class="clName"><b>${names[type]}</b><small>${networks[type]?.model || 'LMR-240'}</small></div>
        <div class="clGain"><small>${t('Gain','增益')} · dB</small><span class="clNum"></span></div>
        <div><small>NF · dB</small><span class="clNum"></span></div>
        <div><small>${t('Out','輸出')} · dBm</small><span class="clNum"></span></div>
        <div class="clButtons">${actions.map(([action, label, path]) => {
          const disabled = action === 'up' && i === 0 || action === 'down' && i === stages.length - 1;
          return `<button type="button" aria-label="${label} · ${i + 1} ${names[type]}" title="${label}" data-move="${action}" ${disabled ? 'disabled' : ''}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg></button>`;
        }).join('')}</div>
        ${type === 'cable' ? `<label>${t('Length','長度')}<input type="range" min="1" max="100" step="1" value="${meters}"
          aria-label="${t('Cable length','同軸線長度')} ${i + 1}" data-length="${i}"><output></output></label>` : ''}
        <small class="clWarn" hidden></small>
      </div>`).join('');
    const full = stages.length >= maxStages;
    root.querySelectorAll('[data-append]').forEach(btn => btn.disabled = full);
    q('.clAdd b').textContent = (full ? t('Full','已滿') : t('Add stage','新增元件')) + ' · ' + stages.length + '/' + maxStages;
    update();
  }

  function update() {
    const chain = calcChain(stages, freq, power);
    fSlider.previousElementSibling.textContent = freq + ' MHz';
    pSlider.previousElementSibling.textContent = power + ' dBm';
    fSlider.setAttribute('aria-valuetext', freq + ' MHz');
    pSlider.setAttribute('aria-valuetext', power + ' dBm');
    const stats = [chain.pout, chain.gain, chain.nf];
    root.querySelectorAll('.clStats strong').forEach((el,i) => el.textContent = format(stats[i]));
    q('.clPlot').innerHTML = strip(chain, power, t('In','輸入'));
    const prompt = q('.clPrompt');
    prompt.classList.toggle('clAlert', Boolean(chain.error));
    if (chain.error) {
      const index = chain.error.index + 1;
      const intro = t('Stage ' + index + ' · ', '第 ' + index + ' 級 · ');
      const why = {
        compression: t('Gain compression reached 0.1 dB or more. Lower the drive to restore the small-signal noise estimate.',
          '增益壓縮達到 0.1 dB 以上。降低輸入功率即可恢復小訊號雜訊估算。'),
        drive: t('Input exceeds the device rating. Lower the input level to restore downstream readings.',
          '輸入已超過元件額定值，降低輸入功率即可恢復後續讀數。'),
        range: t('Frequency outside the data table.','頻率超出資料表範圍。'),
        missingNF: t('Noise figure unavailable at this frequency.','此頻率沒有雜訊指數資料。')
      };
      prompt.textContent = intro + why[chain.error.issue];
    } else if (!stages.length) {
      prompt.textContent = t('Direct connection. Add a stage below to follow the power through it.',
        '目前為直通連線。請在下方新增元件，觀察傳輸功率。');
    } else if (!stages.some(s => s.type === 'amp')) {
      prompt.textContent = t('For matched passive stages at 290 K, the total noise figure equals the total loss in dB.',
        '在 290 K 下，匹配的被動元件總雜訊指數等於總損耗（dB）。');
    } else if (stages.length === 1) {
      prompt.textContent = t('Add an attenuator. Move it before the amplifier and watch the noise figure.',
        '新增衰減器，將它移到放大器前方，觀察雜訊指數。');
    } else {
      const firstAmp = stages.findIndex(s => s.type === 'amp');
      if (firstAmp > 0) {
        const penalty = format(power - chain.results[firstAmp].pin);
        prompt.textContent = t(`The signal loses ${penalty} dB before the amplifier. Move the amplifier to the top and compare the noise figure. Watch for compression.`,
          `訊號進入放大器前已損失 ${penalty} dB。請把放大器移到最前方，比較雜訊指數，也留意增益壓縮。`);
      } else {
        prompt.textContent = t('Early gain makes the noise added by later stages less important. Move the amplifier down and compare the noise figure.',
          '先放大訊號，可減少後級雜訊對整體雜訊指數的影響。將放大器下移並比較雜訊指數。');
      }
    }
    root.querySelectorAll('.clStage').forEach((el, i) => {
      const stage = chain.results[i];
      const values = [stage.gain, stage.nf, stage.pout];
      el.querySelectorAll('.clNum').forEach((v, j) => v.textContent = format(values[j]));
      const length = el.querySelector('[data-length]');
      if (length) {
        const label = stages[i].meters + ' m';
        length.nextElementSibling.textContent = label;
        length.setAttribute('aria-valuetext', label);
      }
      const warning = el.querySelector('.clWarn');
      warning.textContent = stage.issue === 'compression'
        ? t('Gain reduced by ', '增益減少 ') + format(stage.compression) + ' dB · ' + t('Input P1dB ', '輸入 P1dB ') + format(stage.p1in) + ' dBm'
        : stage.issue === 'drive'
          ? t('Input limit ', '輸入上限 ') + format(networks[stage.type].maxPower) + ' dBm' : '';
      warning.hidden = !warning.textContent;
      warning.style.display = warning.hidden ? 'none' : '';
    });
  }

  root.addEventListener('input', e => {
    if (e.target === fSlider) freq = Number(fSlider.value);
    else if (e.target === pSlider) power = Number(pSlider.value);
    else if (e.target.hasAttribute('data-length')) stages[Number(e.target.dataset.length)].meters = Number(e.target.value);
    else return;
    update();
  });
  root.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    const {example, append, move} = button.dataset;
    if (example !== undefined) return useExample(Number(example));
    if (append && stages.length < maxStages) {
      stages.push(makeStage(append));
      layout();
      return;
    }
    if (!move) return;
    const i = Number(button.closest('[data-stage]').dataset.stage);
    let j = i;
    if (move === 'remove') {
      stages.splice(i, 1);
      j = Math.min(i, stages.length - 1);
    } else {
      j += move === 'up' ? -1 : 1;
      if (j < 0 || j >= stages.length) return;
      [stages[i], stages[j]] = [stages[j], stages[i]];
    }
    layout();
    const target = q(`[data-stage="${j}"] [data-move="${move}"]:enabled`) ||
      q(`[data-stage="${j}"] [data-move]:enabled`) || q('[data-append]');
    target?.focus({preventScroll: true});
  });
  useExample(0);
}
