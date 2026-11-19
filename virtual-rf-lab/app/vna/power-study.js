(function(){
  'use strict';
  const host=document.getElementById('view-sa'),C=window.PowerStudyCore;if(!host||!C)return;
  let rows=[];
  const panel=document.createElement('details');panel.className='sa-panel power-study';panel.id='power-study';
  panel.innerHTML='<summary>功率實驗紀錄 <small>手動記錄 · 壓縮與 IM3</small></summary><p>在 3D Lab 載入 SA 壓縮或雙音互調接線。從低功率開始，開啟 RF，完成 Single 後記錄。每次提高來源功率，再 Single。雙音功率是每音功率。</p><div class="power-study-actions"><button type="button" id="power-study-record">記錄本次量測</button><button type="button" id="power-study-undo">移除最後一筆</button><button type="button" id="power-study-export">匯出 CSV</button><button type="button" id="power-study-clear">清空紀錄</button></div><p id="power-study-message" role="status" aria-live="polite">僅記錄完成的 CLEAR / POS 曲線。紀錄留在此分頁，重新整理前請匯出。</p><div style="overflow-x:auto"><table><caption>來源設定平面與 SA 讀值；不是 DUT 去嵌入量測</caption><thead><tr><th>每音輸入 dBm</th><th>主訊號 dBm</th><th>IM3 dBm</th><th>增益下降 dB</th></tr></thead><tbody id="power-study-rows"></tbody></table></div><p id="power-study-result"></p><p id="power-study-note"></p>';
  host.append(panel);
  const style=document.createElement('style');style.textContent='.power-study{margin:20px 0;padding:16px;border:1px solid var(--line,#34414b);border-radius:12px}.power-study summary{cursor:pointer;font-weight:600}.power-study summary small{font-weight:400;opacity:.65;margin-left:12px}.power-study p{font-size:13px;line-height:1.65}.power-study-actions{display:flex;gap:8px;flex-wrap:wrap}.power-study table{border-collapse:collapse;width:100%;font-size:13px}.power-study th,.power-study td{text-align:left;padding:10px;border-bottom:1px solid #34414b}.power-study caption{text-align:left;padding:12px 0;opacity:.65}.power-study button:disabled{opacity:.4}';document.head.append(style);
  const $=id=>document.getElementById(id),number=x=>Number.isFinite(x)?x.toFixed(2):'未確認';
  function render(){
    $('power-study-rows').replaceChildren();
    for(const r of rows){const tr=document.createElement('tr');for(const value of [number(r.sourcePowerDbm),r.measurements.slice(0,r.mode==='two-tone'?2:1).map(m=>number(m.powerDbm)).join(' / '),r.mode==='two-tone'?r.measurements.slice(2).map(m=>number(m.powerDbm)).join(' / '):'—',number(rows[0].gainDb-r.gainDb)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}$('power-study-rows').append(tr);}
    const result=C.summary(rows);$('power-study-result').textContent=rows[0]?.mode==='two-tone'?'來源平面 IP3 · '+number(result.iip3SourceDbm)+' dBm':'相對首筆的 1 dB 壓縮點 · '+number(result.p1dbSourceDbm)+' dBm';$('power-study-note').textContent=result.note;
    for(const id of ['export','undo','clear'])$('power-study-'+id).disabled=!rows.length;
  }
  $('power-study-record').onclick=()=>{try{const row=C.captureRow(window.LabSA?.snapshot(),window.LabBench?.settings(),window.LabBench?.experimentSignature?.());rows=C.append(rows,row);render();$('power-study-message').textContent='已記錄第 '+rows.length+' 筆。調高來源功率後重新 Single。';}catch(e){$('power-study-message').textContent=e.message;}};
  $('power-study-undo').onclick=()=>{rows=rows.slice(0,-1);render();$('power-study-message').textContent='已移除最後一筆。';};
  $('power-study-clear').onclick=()=>{rows=[];render();$('power-study-message').textContent='已清空此分頁的實驗紀錄。';};
  $('power-study-export').onclick=()=>{const url=URL.createObjectURL(new Blob(['\ufeff'+C.csv(rows)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='virtual-rf-lab-power-study.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  render();
})();
