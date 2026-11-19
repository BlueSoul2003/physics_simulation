/* RSA3030N learning panel. All RF input comes from the same live 3D bench. */
(function () {
  'use strict';
  const root = document.getElementById('sa-root');
  if (!root) return;
  const $ = id => document.getElementById(id);
  const C = window.SaCore;
  const colors = ['#f3d04d','#74dcb0','#bd9ef2','#74c7ed','#ef937d','#d5e0e9'];
  const frequency = (hz,digits=6) => !Number.isFinite(hz) ? '—' : Math.abs(hz) >= 1e9 ? (hz/1e9).toFixed(digits)+' GHz' : Math.abs(hz) >= 1e6 ? (hz/1e6).toFixed(6)+' MHz' : Math.abs(hz) >= 1e3 ? (hz/1e3).toFixed(3)+' kHz' : hz.toFixed(1)+' Hz';
  const bw = hz => hz >= 1e6 ? hz/1e6+' MHz' : hz >= 1e3 ? hz/1e3+' kHz' : hz+' Hz';
  const num = (x,d=2) => Number.isFinite(x) ? x.toFixed(d) : '—';
  let controller = null, provider = () => ({connected:false,sourceEnabled:false,frequencyHz:2e9,powerDbm:null,path:[]}), panel='freq', view='vna';
  root.innerHTML = `
  <div class="sa-heading"><div><p class="eyebrow">INSTRUMENT REFERENCE / RIGOL TECHNOLOGIES</p><h1>RIGOL <strong>RSA3030N</strong></h1><p class="subtitle">9 kHz–3 GHz · GPSA · RSA3000-PA option · 50 Ω <span id="sa-extra-option"></span></p></div><div class="sa-heading-note">從接線到頻譜，使用同一台 SA。<br>原創操作重建 · 教學接收器模型</div></div>
  <main class="sa-workspace">
  <section class="sa-source" aria-label="與 3D 桌面共用的訊號源"><div class="sa-source-path"><small>LIVE BENCH INPUT / RF IN</small><strong id="sa-input-path">等待桌面模型</strong></div><label for="sa-source-frequency">SG Frequency · GHz<input id="sa-source-frequency" type="number" min="1" max="3" step="0.001" value="2"></label><label for="sa-source-power">SG Power / tone · dBm<input id="sa-source-power" type="number" min="-80" max="0" step="1" value="-30"></label><button id="sa-source-output" aria-pressed="false">SG RF OFF</button><button id="sa-bench-link">返回 3D 接線</button></section>
  <section class="sa-chassis" aria-label="RIGOL RSA3030N GPSA 操作面板">
  <div class="sa-chassis-top"><span class="sa-wordmark">RIGOL</span><strong>RSA3030N</strong><span>REAL-TIME SPECTRUM ANALYZER</span><span class="sa-gpsa">GPSA</span></div>
  <div class="sa-instrument"><section class="sa-display" aria-label="RSA3030N 頻譜顯示">
  <div class="sa-display-top"><div><strong id="sa-state">HOLD</strong> <span id="sa-capture-status">等待量測</span></div><span id="sa-count">TRACE 1 / CLEAR WRITE</span></div>
  <div class="sa-live-settings"><span id="sa-display-ref">Ref 0 dBm</span><span id="sa-display-scale">10 dB/div</span><span id="sa-display-att">Att 10 dB</span><span id="sa-display-pa">PA OFF</span></div>
  <svg id="sa-spectrum" class="sa-plot" viewBox="0 0 900 460" role="img" aria-label="RSA3030N 掃頻頻譜；點選曲線移動 Marker"></svg>
  <div id="sa-trace-legend" class="sa-trace-legend"></div>
  <div class="sa-display-bottom"><span id="sa-display-center"></span><span id="sa-display-span"></span><span id="sa-display-points"></span><span id="sa-display-rbw"></span><span id="sa-display-vbw"></span><span id="sa-display-sweep"></span></div>
  <div class="sa-marker-band"><strong id="sa-marker-label">M1</strong><output id="sa-marker-readout">—</output><input id="sa-marker-slider" type="range" min="0" max="800" value="400" aria-label="SA Marker 旋鈕"></div>
  </section>
  <aside class="sa-front-controls"><div class="sa-hardkeys" aria-label="RSA3030N 功能按鍵">
  <button data-sa-panel="freq" aria-pressed="true">FREQ</button><button data-sa-panel="span">SPAN</button><button data-sa-panel="ampt">AMPT</button><button data-sa-panel="bw">BW/Det</button><button data-sa-panel="sweep">Sweep</button><button data-sa-panel="trace">Trace</button><button data-sa-panel="marker">Marker</button><button id="sa-peak-hard">Peak</button><button id="sa-preset">Preset</button></div>
  <section class="sa-softpanel" id="sa-panel-freq"><p class="eyebrow">FREQUENCY</p><label for="sa-center">Center Freq · GHz</label><input id="sa-center" type="number" step="0.000000001" value="2"><div class="sa-field-pair"><label for="sa-start">Start · GHz<input id="sa-start" type="number" step="0.000000001" value="1.95"></label><label for="sa-stop">Stop · GHz<input id="sa-stop" type="number" step="0.000000001" value="2.05"></label></div><button id="sa-marker-center">Mkr → CF</button><p>SA 調諧獨立於 SG。只移動 Center，不會改變訊號源的頻率。此模擬掃頻限 9 kHz–3 GHz。</p></section>
  <section class="sa-softpanel" id="sa-panel-span" hidden><p class="eyebrow">SPAN</p><label for="sa-span">Span · MHz</label><input id="sa-span" type="number" min="0.0001" step="0.001" value="100"><div class="sa-inline-buttons"><button id="sa-span-half">Span ÷ 2</button><button id="sa-span-double">Span × 2</button></div><button id="sa-full-span">Full Span · 教學範圍</button><p>標準配置最小非零 Span 為 100 Hz。窄 Span 可看清 RBW 濾波後的線寬。Zero Span 時域模式尚未實作。</p></section>
  <section class="sa-softpanel" id="sa-panel-ampt" hidden><p class="eyebrow">AMPLITUDE</p><div class="sa-field-pair"><label for="sa-ref">Ref Level · dBm<input id="sa-ref" type="number" min="-170" max="30" step="0.01" value="0"></label><label for="sa-scale">Scale · dB/div<input id="sa-scale" type="number" min="0.1" max="20" step="0.1" value="10"></label></div><label for="sa-atten">Input Att · dB</label><input id="sa-atten" type="number" min="0" max="50" step="1" value="10"><label class="sa-check"><input id="sa-atten-auto" type="checkbox" checked> Attenuation Auto</label><label class="sa-check"><input id="sa-preamp" type="checkbox"> Preamp ON · PA option</label><p>校正後的強訊號讀值維持輸入端功率；Att 與 PA 主要改變底噪與可用範圍。Ref Level 是畫面頂端。</p></section>
  <section class="sa-softpanel" id="sa-panel-bw" hidden><p class="eyebrow">BANDWIDTH / DETECTOR</p><div class="sa-field-pair"><label for="sa-rbw">RBW<select id="sa-rbw"></select></label><label for="sa-vbw">VBW<select id="sa-vbw"></select></label></div><div class="sa-field-pair"><label class="sa-check"><input id="sa-rbw-auto" type="checkbox"> RBW Auto</label><label class="sa-check"><input id="sa-vbw-auto" type="checkbox"> VBW Auto</label></div><label for="sa-detector">Active Trace Detector</label><select id="sa-detector"><option value="NORM">Normal</option><option value="POS">Positive Peak</option><option value="NEG">Negative Peak</option><option value="SAMP">Sample</option><option value="RMS">RMS Average</option><option value="VOLT">Voltage Average</option></select><p>RBW 決定頻率選擇性和接收噪聲；VBW 處理檢波後的起伏。低於 1 kHz RBW 時手冊採 FFT 掃頻。</p></section>
  <section class="sa-softpanel" id="sa-panel-sweep" hidden><p class="eyebrow">SWEEP / FREE RUN TRIGGER</p><label for="sa-points">Sweep Points</label><input id="sa-points" type="number" min="101" max="10001" step="1" value="801"><label for="sa-sweep-time">Sweep Time · s</label><input id="sa-sweep-time" type="number" min="0.001" max="4000" step="0.001" value="0.1"><label class="sa-check"><input id="sa-sweep-auto" type="checkbox" checked> Sweep Time Auto</label><label for="sa-sweep-count">Average / Hold Count</label><input id="sa-sweep-count" type="number" min="1" max="10000" step="1" value="100"><p>Single 在 Average／Max Hold／Min Hold 時完成指定次數。此版使用 Free Run 觸發；時間為明示的教學估算。</p></section>
  <section class="sa-softpanel" id="sa-panel-trace" hidden><p class="eyebrow">TRACE / SIX TRACES</p><div id="sa-trace-select" class="sa-trace-table"></div><label for="sa-trace-mode">Trace Type</label><select id="sa-trace-mode"><option value="CLEAR">Clear Write</option><option value="MAX">Max Hold</option><option value="MIN">Min Hold</option><option value="AVERAGE">Average</option><option value="VIEW">View</option><option value="BLANK">Blank</option></select><label for="sa-average-type">Average Type</label><select id="sa-average-type"><option value="LOG">Log Power</option><option value="RMS">RMS / Power</option><option value="VOLTAGE">Voltage / Scalar</option></select><button id="sa-clear-traces">Restart Traces</button><p>Max Hold 和 View 可保留歷史訊號。切換來源後會標示舊資料；需要新底噪時先 Restart，再 Single。</p></section>
  <section class="sa-softpanel" id="sa-panel-marker" hidden><p class="eyebrow">MARKER / SEARCH</p><div class="sa-field-pair"><label for="sa-marker-select">Marker<select id="sa-marker-select"></select></label><label for="sa-marker-trace">Marker Trace<select id="sa-marker-trace"></select></label></div><label class="sa-check"><input id="sa-marker-on" type="checkbox" checked> Marker ON</label><label for="sa-marker-mode">Mode</label><select id="sa-marker-mode"><option value="NORMAL">Normal</option><option value="DELTA">Delta</option></select><label for="sa-marker-frequency">Frequency · GHz</label><input id="sa-marker-frequency" type="number" step="0.000000001" value="2"><label for="sa-marker-reference">Delta Reference · GHz</label><input id="sa-marker-reference" type="number" step="0.000000001" value="2"><div class="sa-inline-buttons"><button data-sa-peak="MAX">Peak</button><button data-sa-peak="NEXT">Next</button></div><div class="sa-inline-buttons"><button data-sa-peak="LEFT">Left</button><button data-sa-peak="RIGHT">Right</button></div></section>
  <div class="sa-acquire"><button id="sa-single">Single</button><button id="sa-run" aria-pressed="false">Run</button><button id="sa-hold">Stop</button></div><label class="sa-speed">教學時間<select id="sa-speed"><option value="1">估算 ×1</option><option value="20" selected>加速 ×20</option><option value="1000">加速 ×1000</option></select></label>
  <details class="sa-keypad"><summary>DATA ENTRY · 數字鍵 / 旋鈕</summary><label for="sa-entry-target">Target</label><select id="sa-entry-target"><option value="centerHz">Center Frequency</option><option value="spanHz">Span</option><option value="startHz">Start Frequency</option><option value="stopHz">Stop Frequency</option><option value="rbwHz">RBW</option><option value="vbwHz">VBW</option><option value="refLevelDbm">Ref Level / dBm</option><option value="attenuationDb">Attenuation / dB</option></select><input id="sa-entry" aria-label="SA 數字輸入" inputmode="decimal" value="2"><div class="sa-number-keys" id="sa-number-keys"></div><p class="sa-note">頻率用 GHz／MHz／kHz／Hz；振幅使用 Enter。</p></details>
  </aside></div>
  <div class="sa-chassis-bottom"><span>PRIVATE LEARNING SIMULATOR</span><div class="sa-jack disabled"><i></i><span>TG OUTPUT<small>OFF · 未實作</small></span></div><a href="#bench">查看 RF 接線 ↗</a><div class="sa-jack in"><i></i><span>RF INPUT<small>50 Ω · N female</small></span></div></div></section>
  <section class="sa-feedback"><p id="sa-message" role="status" aria-live="polite">在 3D 桌面接好訊號，再按 Single。</p><button id="sa-lab-setup">載入 2 GHz 教學接線</button></section><p id="sa-warning" class="sa-note sa-warnings"></p><p id="sa-error" class="sa-error" role="alert" hidden></p>
  <section class="sa-environment" aria-labelledby="sa-environment-heading">
    <div class="sa-environment-heading"><div><p class="eyebrow">SPECIFICATION → RECEIVER → MEASUREMENT</p><h2 id="sa-environment-heading">環境與接收器模型</h2><p>這些是實驗室的模擬條件；改變後重新掃描，就會影響量測。</p></div><div class="sa-experiment-buttons"><button id="sa-phase-lesson">相位噪聲實驗</button><button id="sa-temperature-lesson">溫漂實驗</button></div></div>
    <div class="sa-environment-controls">
      <fieldset><legend>01 · 噪聲規格</legend><label for="sa-danl-profile">DANL 數據基準<select id="sa-danl-profile"><option value="TYPICAL">典型上限 · Typical</option><option value="LIMIT">規格上限 · Spec limit</option></select></label><label class="sa-check"><input id="sa-phase-noise" type="checkbox"> SA 本振相位噪聲</label><p>上限作為模型錨點，不是某台真機的量測曲線。SG 為理想單音／雙音源，未加入來源本身失真。</p><label class="sa-check"><input id="sa-components" type="checkbox"> 顯示平均噪聲分量</label></fieldset>
      <fieldset><legend>02 · 溫度與準備狀態</legend><label for="sa-temperature">儀器環境溫度 · °C<input id="sa-temperature" type="number" min="0" max="50" step="1" value="25"></label><div class="sa-field-pair"><label for="sa-warmup">暖機 · 分鐘<input id="sa-warmup" type="number" min="0" max="240" step="1" value="40"></label><label for="sa-acclimation">環境穩定 · 小時<input id="sa-acclimation" type="number" min="0" max="24" step="0.5" value="2"></label></div><p>原廠條件為暖機 40 分鐘、環境穩定 2 小時。熱噪聲採固定 noise factor 的 T 比例近似；未虛構原廠 dB/°C 曲線。</p></fieldset>
      <fieldset><legend>03 · 頻率基準與個體差異</legend><label for="sa-reference-option">參考振盪器<select id="sa-reference-option"><option value="STANDARD">標準參考</option><option value="OCXO_C08">OCXO-C08 選件</option></select></label><label class="sa-check"><input id="sa-reference-error" type="checkbox"> 套用固定個體的頻率偏差</label><div class="sa-field-pair"><label for="sa-calibration-age">距離校準 · 年<input id="sa-calibration-age" type="number" min="0" max="10" step="0.1" value="0"></label><label for="sa-realization">虛擬個體 ID<input id="sa-realization" type="number" min="0" max="4294967295" step="1" value="1"></label></div><p>同一 ID 的偏差可重現；每次掃描的噪聲仍會改變。溫漂形狀是受規格上限約束的假設。</p></fieldset>
    </div>
    <div id="sa-realism-summary" class="sa-realism-summary" aria-live="polite">重新掃描後，這裡會顯示該次量測的模型數據。</div>
    <p class="sa-model-boundary">相位噪聲官方條件：500 MHz、20–30°C，偏移 1 kHz–1 MHz。2 GHz 實驗借用此參考曲線，屬於跨載波推估；支援區間以外的相位噪聲未知。DANL 和多項振幅規格只列 20–30°C，超出時不能宣稱符合原廠精度。</p>
    <details class="sa-model-explanation"><summary>這些數據如何進入量測？</summary><ol><li><strong>DANL → 接收器底噪：</strong>依頻段、PA 與數據基準取值，按明示的 Log/Sample 統計與 ENBW 慣例轉成線性功率密度，再積分 RBW；Att、VBW 和 detector 繼續作用。官方未說明 DANL 的完整正規化慣例，此處是模型選擇。</li><li><strong>Phase noise → 裙帶：</strong>對 1 kHz、10 kHz、100 kHz、1 MHz 的官方典型上限作對數插值，再與 RBW 響應積分。它隨輸入 carrier 功率改變；RF OFF 時不產生該裙帶。</li><li><strong>溫度 → 熱噪聲與頻率：</strong>底噪採 10 log₁₀[(T+273.15)/298.15] dB 的熱噪聲近似；頻率偏差由校準、老化及規格範圍內的假設溫漂組合。暖機不足只標示規格不適用，沒有捏造暫態曲線。</li></ol><p>虛線顯示模型的線性平均功率分量，不等於 Peak／Log Average 檢波後的顯示值。模型受官方數據約束，但尚未經實機驗證。</p><table><caption>使用的 SSB 相位噪聲典型上限 · 500 MHz / 20–30°C</caption><thead><tr><th>Carrier offset</th><th>1 kHz</th><th>10 kHz</th><th>100 kHz</th><th>1 MHz</th></tr></thead><tbody><tr><th>L(f) · dBc/Hz</th><td>−90</td><td>−102</td><td>−102</td><td>−112</td></tr></tbody></table></details>
  </section>
  <div class="sa-docs"><details open><summary>第一個 RSA3030N 實驗 · 將操作與結果連起來</summary><ol><li>按「載入 2 GHz 教學接線」，建立 SG → Amplifier A → RSA3030N。SG 為 2 GHz、−30 dBm，預設 RF OFF。開啟 RF，再按 <strong>Single → Peak</strong>，讀值應接近 −10 dBm。</li><li>將 SA Center 改成 2.2 GHz，Span 保持 100 MHz。訊號離開畫面；SG 仍然是 2 GHz。把 Center 改回 2 GHz。</li><li>選 BW/Det，把 RBW 由 100 kHz 降至 10 kHz，再 Single。線寬和底噪會下降；VBW 調小則讓檢波後的起伏更平滑。</li><li>回 3D 桌面串入 10 dB 衰減器，再 Single / Peak，讀值約 −20 dBm。關閉 SG RF，重新掃描後只剩接收器噪聲。</li></ol><p>SA 面板、3D 儀器小螢幕與桌面頻譜共用量測。VNA 儀器面板維持自己的量測狀態。切換到 VNA、重載或還原桌面會關閉 SG。</p></details>
  <details><summary>官方文件、確切配置與在售依據</summary><p><strong>RIGOL RSA3030N + RSA3000-PA，GPSA 模式，TG OFF。</strong>官方銷售頁在 2026-10-11 核對時仍可購買。標準 RBW 依較新的 datasheet 為 1 Hz–3 MHz；未安裝 BW1 延伸選件。</p><p>Datasheet DSD21107-1110，2024.12（官方目錄 V3.0 / 2025-02-07）；User Guide UGD21102-1110。舊版操作手冊列的 RBW 下限 10 Hz，由新版規格的 1 Hz 覆蓋，其餘操作名稱與流程參照手冊。</p><p><a href="https://www.rigolna.com/products/spectrum-analyzers/rsa3000/rsa3030n/" target="_blank" rel="noopener">官方型號 / 購買頁 ↗</a> · <a href="https://download.rigol.com/en/Manual/Spectrum%20Analyzer/RSA3000/RSA3000_Datasheet_EN.pdf" target="_blank" rel="noopener">官方 Datasheet ↗</a> · <a href="https://download.rigol.com/en/Manual/Spectrum%20Analyzer/RSA3000/RSA3000_UserGuide_EN.pdf" target="_blank" rel="noopener">官方 User Guide ↗</a></p><p>實機另有 RTSA、TG、VNA 及可選 EMI 功能；這版模擬 GPSA 單音與多頻線量測。SA 造型和操作介面為原創重建，沒有使用原廠韌體或軟體。</p></details>
  <details><summary>模擬到哪裡 · 保存和匯出</summary><p>頻率、頻寬、衰減、前置放大器、六條曲線、八個 Marker 和操作限制對照官方文件。高斯 RBW、接收器噪聲、VBW 平滑、檢波與掃頻時間採可重現的教學近似，<strong>未經實機驗證，不代表 datasheet 保證精度</strong>。</p><p>線纜損耗和相位由桌面模型提供。已加入指定偏移區間的相位噪聲模型與明示的溫度假設；DUT 諧波、IM3 與壓縮使用明示的教學假設；未加入接收器自身失真、廠內校準或外部觸發。低於 9 kHz、Zero Span 及 PA 在 100 kHz 以下不在此模擬範圍。Held Trace 是歷史資料。</p><div class="sa-downloads"><button id="sa-save">保存 SA Session</button><button id="sa-load">載入 Session</button><button id="sa-export">匯出 Trace CSV</button></div><input id="sa-file" type="file" accept=".json,application/json" hidden><p>本機 JSON 並非 RIGOL 狀態檔；載入回到 Stop，並將共用 SG 設為 RF OFF。接線桌面請在 3D 分頁另存。</p></details></div>
  </main>`;
  if (!C || !window.SaControl) {
    $('sa-error').hidden=false; $('sa-error').textContent='SA 模型尚未載入，請重新整理。'; return;
  }
  function message(value) { $('sa-message').textContent=value; }
  function safe(fn) { return (...args) => { $('sa-error').hidden=true; try { const value=fn(...args); if(value?.catch)value.catch(fail); } catch(error) { fail(error); } }; }
  function fail(error) { $('sa-error').textContent='設定未套用：'+error.message; $('sa-error').hidden=false; render(); }
  function choosePanel(value) { panel=value; document.querySelectorAll('[data-sa-panel]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.saPanel===value))); document.querySelectorAll('.sa-softpanel').forEach(p=>p.hidden=p.id!=='sa-panel-'+value); }
  const sequence = max => { const result=[]; for(let decade=1;decade<=max;decade*=10)for(const m of [1,3])if(m*decade<=max)result.push(m*decade);return result; };
  for(const [id,max] of [['sa-rbw',3e6],['sa-vbw',1e7]])for(const v of sequence(max)){const o=document.createElement('option');o.value=v;o.textContent=bw(v);$(id).append(o);}
  for(let i=0;i<8;i++){const o=document.createElement('option');o.value=i;o.textContent='M'+(i+1);$('sa-marker-select').append(o);}
  for(let i=0;i<6;i++){
    const o=document.createElement('option');o.value=i;o.textContent='Trace '+(i+1);$('sa-marker-trace').append(o);
    const b=document.createElement('button');b.textContent='T'+(i+1);b.style.color=colors[i];b.onclick=()=>{controller.activeTrace=i;render();};$('sa-trace-select').append(b);
  }
  for(const item of ['7','8','9','GHz','4','5','6','MHz','1','2','3','kHz','0','.','−','Hz','⌫','C','Enter']){
    const b=document.createElement('button');b.textContent=item;
    if(['GHz','MHz','kHz','Hz','Enter'].includes(item))b.dataset.saUnit=item;
    if(item==='⌫')b.className='sa-backspace';
    b.onclick=safe(()=>{const entry=$('sa-entry');if(item==='C')entry.value='';else if(item==='⌫')entry.value=entry.value.slice(0,-1);else if(b.dataset.saUnit){const raw=entry.value.trim();if(!raw)throw Error('請先輸入數字。');const value=Number(raw.replace('−','-'));if(!Number.isFinite(value))throw Error('請輸入有效數值。');const field=$('sa-entry-target').value,isFrequency=field.endsWith('Hz');if(!isFrequency&&item!=='Enter')throw Error('振幅設定請按 Enter，不使用頻率單位。');const multiplier={GHz:1e9,MHz:1e6,kHz:1e3,Hz:1,Enter:1}[item];controller.setSettings({[field]:value*multiplier});message('Data Entry 已套用，請重新掃描。');}else entry.value+=item==='−'?'-':item;});$('sa-number-keys').append(b);
  }
  const fields={
    'sa-center':['centerHz',1e9], 'sa-start':['startHz',1e9], 'sa-stop':['stopHz',1e9], 'sa-span':['spanHz',1e6],
    'sa-ref':['refLevelDbm',1], 'sa-scale':['scaleDb',1], 'sa-atten':['attenuationDb',1], 'sa-rbw':['rbwHz',1], 'sa-vbw':['vbwHz',1],
    'sa-points':['points',1], 'sa-sweep-time':['sweepTimeSeconds',1], 'sa-sweep-count':['averageCount',1],
    'sa-temperature':['temperatureC',1], 'sa-warmup':['warmupMinutes',1], 'sa-acclimation':['acclimationHours',1], 'sa-calibration-age':['calibrationAgeYears',1], 'sa-realization':['realizationSeed',1]
  };
  for(const [id,[key,mult]] of Object.entries(fields))$(id).onchange=safe(()=>{if(!$(id).value.trim())throw Error('請填入數值。');const patch={[key]:Number($(id).value)*mult};if(key==='attenuationDb')patch.attenuationAuto=false;if(key==='sweepTimeSeconds')patch.sweepTimeAuto=false;controller.setSettings(patch);message('設定已更新；按 Single 或 Run 取得新曲線。');});
  const flags=[['sa-rbw-auto','rbwAuto'],['sa-vbw-auto','vbwAuto'],['sa-atten-auto','attenuationAuto'],['sa-preamp','preamp'],['sa-sweep-auto','sweepTimeAuto'],['sa-phase-noise','phaseNoiseEnabled'],['sa-reference-error','referenceErrorEnabled']];
  for(const [id,key] of flags)$(id).onchange=safe(()=>controller.setSettings({[key]:$(id).checked}));
  for(const [id,key] of [['sa-danl-profile','danlProfile'],['sa-reference-option','referenceOption']])$(id).onchange=safe(()=>controller.setSettings({[key]:$(id).value}));
  $('sa-components').onchange=()=>render();
  document.querySelectorAll('[data-sa-panel]').forEach(b=>b.onclick=()=>choosePanel(b.dataset.saPanel));
  $('sa-detector').onchange=safe(()=>controller.setTrace(controller.activeTrace,{detector:$('sa-detector').value}));
  $('sa-trace-mode').onchange=safe(()=>controller.setTrace(controller.activeTrace,{mode:$('sa-trace-mode').value}));
  $('sa-average-type').onchange=safe(()=>controller.setSettings({averageType:$('sa-average-type').value}));
  $('sa-clear-traces').onclick=safe(()=>{controller.clearTraces();message('所有曲線已重新開始；按 Single 或 Run。');});
  $('sa-single').onclick=safe(()=>controller.single());$('sa-run').onclick=safe(()=>controller.run());$('sa-hold').onclick=()=>{controller.hold();message('Stop：保留最近完成的曲線。');};
  $('sa-speed').onchange=safe(()=>{controller.speed=Number($('sa-speed').value);render();});
  $('sa-preset').onclick=safe(()=>{controller.preset();choosePanel('freq');message('已套用 GPSA Preset 的教學適配值；保留環境條件，DANL 恢復 Typical（低頻段未提供規格上限）。');});
  $('sa-span-half').onclick=safe(()=>controller.setSettings({spanHz:controller.settings.spanHz/2}));$('sa-span-double').onclick=safe(()=>controller.setSettings({spanHz:controller.settings.spanHz*2}));
  $('sa-full-span').onclick=safe(()=>controller.setSettings({startHz:9000,stopHz:3e9,preamp:false}));
  $('sa-marker-center').onclick=safe(()=>controller.setSettings({centerHz:controller.markers[controller.activeMarker].frequencyHz}));
  $('sa-marker-select').onchange=()=>{controller.activeMarker=Number($('sa-marker-select').value);render();};
  for(const [id,key,convert] of [['sa-marker-on','enabled',x=>x.checked],['sa-marker-mode','mode',x=>x.value],['sa-marker-trace','trace',x=>Number(x.value)],['sa-marker-frequency','frequencyHz',x=>Number(x.value)*1e9],['sa-marker-reference','referenceHz',x=>Number(x.value)*1e9]])$(id).onchange=safe(()=>controller.setMarker(controller.activeMarker,{[key]:convert($(id))}));
  function peak(kind) { choosePanel('marker');controller.peak(kind);render(); }
  $('sa-peak-hard').onclick=safe(()=>peak('MAX'));document.querySelectorAll('[data-sa-peak]').forEach(b=>b.onclick=safe(()=>peak(b.dataset.saPeak)));
  $('sa-marker-slider').oninput=safe(()=>{const m=controller.markers[controller.activeMarker],record=controller.traces[m.trace]?.record;if(record)controller.setMarker(controller.activeMarker,{enabled:true,frequencyHz:record.frequencies[Number($('sa-marker-slider').value)]});});
  $('sa-spectrum').addEventListener('pointerdown',safe(event=>{const r=event.currentTarget.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,((event.clientX-r.left)/r.width*900-69)/805)),m=controller.markers[controller.activeMarker],record=controller.traces[m.trace]?.record;if(record)controller.setMarker(controller.activeMarker,{enabled:true,frequencyHz:record.frequencies[0]+ratio*(record.frequencies.at(-1)-record.frequencies[0])});}));
  function setSource(toggle=false){if(!window.LabBench)throw Error('3D 桌面仍在載入。');const f=$('sa-source-frequency').value,p=$('sa-source-power').value;if(!f.trim()||!p.trim())throw Error('請輸入 SG 頻率與功率。');const patch={frequencyHz:Number(f)*1e9,powerDbm:Number(p)};if(toggle)patch.outputEnabled=!window.LabBench.settings().outputEnabled;window.LabBench.setSource(patch);render();}
  $('sa-source-frequency').onchange=safe(()=>setSource());$('sa-source-power').onchange=safe(()=>setSource());$('sa-source-output').onclick=safe(()=>setSource(true));
  $('sa-bench-link').onclick=()=>{window.dispatchEvent(new CustomEvent('lab:panel',{detail:'bench'}));};
  $('sa-lab-setup').onclick=safe(()=>{if(!window.LabBench)throw Error('桌面仍在載入。');window.LabBench.presetSA();controller.labSetup();choosePanel('freq');message('2 GHz 教學接線已就緒；開啟 SG RF，再按 Single → Peak。');});
  function realismLesson(temperature){
    if(!window.LabBench)throw Error('桌面仍在載入。');window.LabBench.presetSA();controller.labSetup();
    controller.setSettings({centerHz:2e9,spanHz:temperature?20000:2e6,rbwHz:temperature?100:1000,vbwHz:temperature?100:1000,points:2001,refLevelDbm:0,scaleDb:12,attenuationAuto:false,attenuationDb:10,phaseNoiseEnabled:!temperature,referenceErrorEnabled:true,temperatureC:25,warmupMinutes:40,acclimationHours:2,calibrationAgeYears:0,referenceOption:'STANDARD',realizationSeed:temperature?42:1});
    controller.setTrace(0,{mode:'CLEAR',detector:temperature?'POS':'RMS'});$('sa-components').checked=!temperature;choosePanel('bw');render();
    message(temperature?'溫漂實驗已重設為 25°C、標準參考、個體 42。開 SG RF → Single → Peak，再改 50°C 重掃，比較頻率偏差；PN 暫關以分離效應。':'相位噪聲實驗已重設為 25°C、2 MHz Span、1 kHz RBW。開 SG RF → Single，比較 PN 開／關的裙帶；2 GHz 借用 500 MHz 官方參考曲線。');
  }
  $('sa-phase-lesson').onclick=safe(()=>realismLesson(false));$('sa-temperature-lesson').onclick=safe(()=>realismLesson(true));
  function download(text,type,name){const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  $('sa-save').onclick=safe(()=>{controller.hold();download(controller.serialize(),'application/json','rigol-rsa3030n-learning-session.json');message('SA Session 已保存；接線桌面可在 3D 分頁另存。');});
  $('sa-load').onclick=()=>$('sa-file').click();$('sa-file').onchange=safe(async()=>{try{const file=$('sa-file').files[0];if(!file)return;if(file.size>6e6)throw Error('Session 超過 6 MB。');controller.restore(await file.text());window.LabBench?.setSource({outputEnabled:false});controller.hold();message('Session 已載入並停止；SG RF OFF，已存曲線是歷史量測。');}finally{$('sa-file').value='';}});
  $('sa-export').onclick=safe(()=>{const record=controller.record;if(!record)throw Error('尚無 active trace 資料。');const metadata=JSON.stringify({model:'RIGOL RSA3030N + RSA3000-PA / GPSA learning simulation',settings:record.settings,input:record.input,metadata:record.metadata});download('# '+metadata+'\nfrequency_Hz,power_dBm\n'+record.frequencies.map((f,i)=>f+','+record.powerDbm[i]).join('\n'),'text/csv','rsa3030n-teaching-trace.csv');});
  function svg(parent,tag,attrs={},value){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(value!==undefined)n.textContent=value;parent.append(n);return n;}
  function draw() {
    const graph=$('sa-spectrum');graph.replaceChildren();const current=controller.settings,record=controller.record;
    const s=record?.settings||current,L=69,R=874,T=23,D=414,low=current.refLevelDbm-10*current.scaleDb,high=current.refLevelDbm;
    const start=record?.frequencies[0]??s.startHz,stop=record?.frequencies.at(-1)??s.stopHz;
    const x=f=>L+(f-start)/(stop-start)*(R-L),y=v=>D-(Math.max(low,Math.min(high,v))-low)/(high-low)*(D-T);
    for(let i=0;i<=10;i++){
      const py=T+i*(D-T)/10,px=L+i*(R-L)/10;
      svg(graph,'line',{x1:L,y1:py,x2:R,y2:py,stroke:i===0||i===10?'#4c5358':'#2a333a','stroke-dasharray':i===0||i===10?'':'2 3'});
      svg(graph,'line',{x1:px,y1:T,x2:px,y2:D,stroke:i===0||i===10?'#4c5358':'#2a333a','stroke-dasharray':i===0||i===10?'':'2 3'});
      if(i%2===0)svg(graph,'text',{x:L-10,y:py+4,fill:'#a7b6bf','text-anchor':'end','font-size':11,'font-family':'Consolas'},num(high-i*current.scaleDb,high%1?1:0));
    }
    for(let i=0;i<=4;i++)svg(graph,'text',{x:L+i*(R-L)/4,y:440,fill:'#a7b6bf','text-anchor':i===0?'start':i===4?'end':'middle','font-size':11,'font-family':'Consolas'},frequency(start+(stop-start)*i/4));
    svg(graph,'text',{x:19,y:13,fill:'#a7b6bf','font-size':10},'dBm');
    if($('sa-components').checked&&record?.components){
      for(const [key,color]of [['receiverNoiseDbm','#8fa8bb'],['phaseNoiseDbm','#cf91e8']]){
        const values=record.components[key];if(!Array.isArray(values))continue;let d='',connected=false;
        values.forEach((v,i)=>{if(!Number.isFinite(v)){connected=false;return;}d+=(connected?'L':'M')+x(record.frequencies[i]).toFixed(2)+','+y(v).toFixed(2);connected=true;});
        if(d)svg(graph,'path',{d,fill:'none',stroke:color,'stroke-width':1,'stroke-dasharray':'6 4','vector-effect':'non-scaling-stroke'});
      }
    }
    let plotted=0;
    for(const [index,tr]of controller.traces.entries())if(tr.record&&tr.mode!=='BLANK'){
      const r=tr.record;if(r.frequencies[0]!==start||r.frequencies.at(-1)!==stop)continue;
      const d=r.frequencies.map((f,i)=>(i?'L':'M')+x(f).toFixed(2)+','+y(r.powerDbm[i]).toFixed(2)).join('');
      svg(graph,'path',{d,fill:'none',stroke:colors[index],'stroke-width':index===controller.activeTrace?1.55:1.05,'vector-effect':'non-scaling-stroke',opacity:controller.stale?.65:1});plotted++;
    }
    const spectral=controller.record?.input?.tones;
    if(spectral)for(const tone of spectral){if(tone.frequencyHz<start||tone.frequencyHz>stop)continue;const px=x(tone.frequencyHz);svg(graph,'line',{x1:px,x2:px,y1:24,y2:51,stroke:'#e7b979','stroke-dasharray':'2 3'});svg(graph,'text',{x:Math.max(55,Math.min(890,px)),y:20,fill:'#e7b979','text-anchor':'middle','font-size':10},tone.label);}
    if(!plotted)svg(graph,'text',{x:475,y:213,fill:'#718493','text-anchor':'middle','font-size':15},'按 Single，掃描已接好的 RF 路徑');
    for(const [i,m]of controller.markers.entries()){
      if(!m.enabled)continue;const r=controller.traces[m.trace]?.record;if(!r||controller.traces[m.trace].mode==='BLANK'||r.frequencies[0]!==start||r.frequencies.at(-1)!==stop)continue;
      const position=Math.max(0,Math.min(r.frequencies.length-1,Math.round((m.frequencyHz-start)/(stop-start)*(r.frequencies.length-1)))),px=x(r.frequencies[position]),py=y(r.powerDbm[position]);
      svg(graph,'path',{d:`M${px-5},${py-12}L${px+5},${py-12}L${px},${py-4}Z`,fill:colors[m.trace]});svg(graph,'text',{x:px,y:Math.max(15,py-16),fill:colors[m.trace],'text-anchor':'middle','font-size':11},String(i+1));
    }
  }
  function setValue(id,value){if(document.activeElement!==$(id))$(id).value=value;}
  function renderSource(){let input;try{input=provider();}catch{input={connected:false,sourceEnabled:false};}const source=window.LabBench?.settings();$('sa-input-path').textContent=input.connected?(input.pathText||'SG → 已接元件 → RSA3030N')+(input.sourceEnabled?' · RF ON':' · RF OFF'):(input.message||'尚未接通：請從 SG OUT 接到 RSA3030N RF IN。');if(source){$('sa-input-path').textContent+=' · '+(source.spectralMode??'single')+(source.spectralMode==='two-tone'?' · 間距 '+((source.toneSpacingHz??20e6)/1e6)+' MHz · 每音功率':'');setValue('sa-source-frequency',source.frequencyHz/1e9);setValue('sa-source-power',source.powerDbm);$('sa-source-output').textContent=source.outputEnabled?'SG RF ON':'SG RF OFF';$('sa-source-output').setAttribute('aria-pressed',String(source.outputEnabled));}}
  function renderRealism(record){
    const box=$('sa-realism-summary');box.replaceChildren();const m=record?.metadata?.realism;
    if(!m){box.textContent=record?'這是未包含新物理模型的歷史曲線；重新掃描後查看規格數據。':'重新掃描後，這裡會顯示該次量測的模型數據。';return;}
    const status=document.createElement('p');
    status.textContent=(controller.stale?'歷史量測 · ':'本次量測 · ')+m.temperatureC+'°C · '+(m.referenceOption==='OCXO_C08'?'OCXO-C08 選件':'標準參考')+' · 個體 '+m.realizationSeed+' · '+(m.warmedUp?'暖機已達 40 分鐘':'暖機不足 40 分鐘')+' · '+(m.acclimatized?'環境穩定已達 2 小時':'環境穩定不足 2 小時');box.append(status);
    const rows=[
      ['DANL 模型錨點',num(m.danlAnchorDbmHz)+' dBm/Hz',(m.danlProfile==='LIMIT'?'規格上限':'典型上限')+' · 原廠條件 20–30°C、Att 0 dB'],
      ['溫度底噪變化',(m.thermalDeltaDb>=0?'+':'')+num(m.thermalDeltaDb,3)+' dB','相對 25°C；固定 noise factor 假設'],
      ['基準造成的頻率偏差（模型）',(m.referenceBiasHz>=0?'+':'')+num(m.referenceBiasHz,2)+' Hz','基準誤差預算 ±'+num(m.referenceBoundPpm,3)+' ppm；不是完整 Marker 不確定度'],
      ['SA 相位噪聲',m.phaseNoiseApplied?'ON · 1 kHz–1 MHz':m.phaseNoiseEnabled?'等待 RF carrier':'OFF',m.phaseNoiseApplied?(m.phaseNoiseCarrierReused?'500 MHz 規格借用至此 carrier':'官方參考 carrier 500 MHz'):'本次未套用 carrier 相位噪聲分量']
    ];
    for(const [label,value,note]of rows){const item=document.createElement('div'),small=document.createElement('small'),strong=document.createElement('strong'),detail=document.createElement('small');small.textContent=label;strong.textContent=value;detail.textContent=note;item.append(small,strong,detail);box.append(item);}
  }
  function render() {
    if(!controller)return;const s=controller.settings,tr=controller.traces[controller.activeTrace],record=controller.record,display={...(record?.settings||s),refLevelDbm:s.refLevelDbm,scaleDb:s.scaleDb};
    for(const [id,[key,mult]]of Object.entries(fields))setValue(id,s[key]/mult);
    for(const [id,key]of flags)$(id).checked=!!s[key];
    setValue('sa-danl-profile',s.danlProfile);setValue('sa-reference-option',s.referenceOption);$('sa-extra-option').textContent=s.referenceOption==='OCXO_C08'?'· OCXO-C08 option':'';
    $('sa-sweep-time').disabled=s.rbwHz<1000;$('sa-sweep-auto').disabled=s.rbwHz<1000;
    setValue('sa-detector',tr.detector);setValue('sa-trace-mode',tr.mode);setValue('sa-average-type',s.averageType);setValue('sa-speed',controller.speed);
    [...$('sa-trace-select').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===controller.activeTrace)));
    const m=controller.markers[controller.activeMarker];setValue('sa-marker-select',controller.activeMarker);setValue('sa-marker-trace',m.trace);$('sa-marker-on').checked=m.enabled;setValue('sa-marker-mode',m.mode);setValue('sa-marker-frequency',m.frequencyHz/1e9);setValue('sa-marker-reference',m.referenceHz/1e9);$('sa-marker-reference').disabled=m.mode!=='DELTA';
    $('sa-state').textContent=controller.state;$('sa-state').classList.toggle('sa-running',controller.state==='SWEEP');$('sa-run').setAttribute('aria-pressed',String(controller.continuous));
    $('sa-capture-status').textContent=controller.stale?'舊資料 · 設定或輸入已變更':controller.state==='SWEEP'?'正在掃描':record?'已完成的量測':'等待量測';
    $('sa-count').textContent='T'+(controller.activeTrace+1)+' / '+tr.mode+' / '+tr.count+' SWEEPS';
    $('sa-display-ref').textContent='Ref '+num(display.refLevelDbm)+' dBm';$('sa-display-scale').textContent=display.scaleDb+' dB/div';$('sa-display-att').textContent='Att '+display.attenuationDb+' dB'+(display.attenuationAuto?' (A)':'');$('sa-display-pa').textContent='PA '+(display.preamp?'ON':'OFF');
    $('sa-display-center').textContent='Center '+frequency(display.centerHz);$('sa-display-span').textContent='Span '+bw(display.spanHz);$('sa-display-points').textContent=display.points+' pts / '+tr.detector;$('sa-display-rbw').textContent='RBW '+bw(display.rbwHz)+(display.rbwAuto?' (A)':'');$('sa-display-vbw').textContent='VBW '+bw(display.vbwHz)+(display.vbwAuto?' (A)':'');$('sa-display-sweep').textContent='SWT '+num(display.sweepTimeSeconds,3)+' s · 估算';
    $('sa-trace-legend').replaceChildren();controller.traces.forEach((t,i)=>{if(t.mode==='BLANK')return;const n=document.createElement('span');n.textContent='T'+(i+1)+' '+t.mode;n.style.color=colors[i];n.dataset.selected=String(i===controller.activeTrace);$('sa-trace-legend').append(n);});
    if($('sa-components').checked&&record?.components)for(const [key,label,color]of [['receiverNoiseDbm','接收器平均底噪','#8fa8bb'],['phaseNoiseDbm','PN 平均分量','#cf91e8']]){if(!record.components[key]?.some(Number.isFinite))continue;const n=document.createElement('span');n.textContent='┄ '+label;n.style.color=color;$('sa-trace-legend').append(n);}
    const r=controller.traces[m.trace]?.mode==='BLANK'?null:controller.traces[m.trace]?.record;let reading=null;try{reading=controller.markerValue();}catch{}
    $('sa-marker-label').textContent=(m.mode==='DELTA'?'Δ':'M')+(controller.activeMarker+1);
    if(r&&m.enabled){const i=Math.max(0,Math.min(r.frequencies.length-1,Math.round((m.frequencyHz-r.frequencies[0])/(r.frequencies.at(-1)-r.frequencies[0])*(r.frequencies.length-1)))),j=Math.max(0,Math.min(r.frequencies.length-1,Math.round((m.referenceHz-r.frequencies[0])/(r.frequencies.at(-1)-r.frequencies[0])*(r.frequencies.length-1))));$('sa-marker-readout').textContent=m.mode==='DELTA'?frequency(r.frequencies[i]-r.frequencies[j])+' / '+num(r.powerDbm[i]-r.powerDbm[j])+' dB':frequency(r.frequencies[i],9)+' / '+num(r.powerDbm[i])+' dBm';$('sa-marker-slider').max=r.frequencies.length-1;setValue('sa-marker-slider',i);$('sa-marker-slider').disabled=false;}else{$('sa-marker-readout').textContent=m.enabled?'等待所選 Trace 量測':'Marker OFF';$('sa-marker-slider').disabled=true;}
    const warnings=record?.metadata?.warnings||[];$('sa-warning').textContent=warnings.join(' · ')+(record?.input?.nonlinear?' · DUT 壓縮／失真為教學模型；未模擬 AM–PM 或接收器自身互調。':'');
    if(controller.error){$('sa-error').textContent='掃描未完成：'+controller.error;$('sa-error').hidden=false;}
    draw();renderSource();renderRealism(record);
    const displayRecord=record?{...record,settings:display,metadata:{...record.metadata,traceMode:tr.mode,traceCount:tr.count},marker:m.trace===controller.activeTrace&&reading?{...reading,number:controller.activeMarker+1,mode:m.mode}:null}:null;
    window.dispatchEvent(new CustomEvent('lab:sa-capture',{detail:{capture:displayRecord,settings:s,stale:controller.stale,state:controller.state,marker:reading}}));
  }
  controller=new window.SaControl.Controller({getInput:()=>provider(),onChange:()=>render()});
  window.LabSA={
    launchLesson(id){
      if(!['sa-level','sa-pn','sa-temperature'].includes(id))throw Error('未知的 RSA3030N 學習實驗。');
      if(!window.LabBench)throw Error('3D 桌面仍在載入。');
      controller.hold();
      if(id==='sa-level'){window.LabBench.presetSA();controller.labSetup();choosePanel('freq');message('初始接線已載入；SG RF OFF。請自行開 RF、Single → Peak。');}
      else realismLesson(id==='sa-temperature');
      controller.hold();return controller.getSnapshot();
    },
    setInputProvider(fn){provider=fn;renderSource();},
    inputChanged(){controller.inputChanged();renderSource();},
    single(){return controller.single();},hold(){controller.hold();},
    snapshot(){return controller.getSnapshot();},
    exportSettings(){return {...controller.settings};},
    validateSettings(value){return C.normalize(value);},
    restoreSettings(value){controller.setSettings(C.normalize(value));controller.hold();},
    render
  };
  window.addEventListener('lab:view',event=>{view=event.detail;if(view!=='sa')controller.hold();else renderSource();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)controller.hold();});
  window.addEventListener('pagehide',()=>controller.hold());
  render();
})();
