(function(root){
  'use strict';
  function captureRow(snapshot,source,signature){
    const r=snapshot?.record,t=snapshot?.traces?.[snapshot.activeTrace];
    if(!r||snapshot.state!=='HOLD'||snapshot.continuous||snapshot.stale||snapshot.error||!snapshot.completedSweeps||t?.stale||t?.mode!=='CLEAR'||t?.count<1)throw Error('請完成一次新的 CLEAR / Single 量測。');
    if(!source?.outputEnabled||!r.input?.sourceEnabled||!r.input.connected||r.input.modelLimit)throw Error('來源須為 RF ON，且接線與模型有效。');
    if(snapshot.input&&JSON.stringify(snapshot.input)!==JSON.stringify(r.input))throw Error('來源或接線已改變，請完成新的 Single。');
    if(r.metadata?.detector!=='POS')throw Error('請使用 Positive Peak (POS) detector。');
    if(!signature||!Number.isFinite(source.powerDbm))throw Error('無法確認量測接線與來源功率。');
    if((r.metadata.warnings||[]).some(w=>/overload|damage|safe-input|above the display|UNCAL/i.test(w)))throw Error('本次量測有超量程或未校準警示，不能加入功率比較。');
    const mode=source.spectralMode||'single';
    if(!['single','two-tone'].includes(mode))throw Error('請使用單音基頻壓縮或雙音互調實驗。諧波實驗請直接觀察 SA。');
    const labels=mode==='two-tone'?['Tone 1','Tone 2','IM3 lower','IM3 upper']:['Fundamental'];
    const indicated=r.metadata.realism?.indicatedLines||[{label:'Fundamental',indicatedHz:r.metadata.realism?.indicatedCarrierHz}];
    const lines=labels.map(label=>indicated.find(x=>x.label===label));
    if(lines.some(x=>!Number.isFinite(x?.indicatedHz)))throw Error('缺少可辨識的頻譜線，請重新載入實驗並量測。');
    const grid=r.frequencies,step=grid?.[1]-grid?.[0],resolution=Math.max(r.settings.rbwHz*3,step*3);
    if(!Number.isFinite(step)||step<=0||grid.length!==r.powerDbm.length)throw Error('量測頻率資料無效。');
    if(lines.some((x,i)=>lines.some((y,j)=>i!==j&&Math.abs(x.indicatedHz-y.indicatedHz)<=resolution)))throw Error('頻譜線尚未分離，請縮小 RBW 或 Span。');
    const measurements=lines.map(line=>{
      const f=line.indicatedHz;
      if(f<grid[0]+step/2||f>grid.at(-1)-step/2)throw Error('請讓所有待量測頻譜線落在 Span 內，並保留邊界。');
      const i=grid.reduce((best,x,j)=>Math.abs(x-f)<Math.abs(grid[best]-f)?j:best,0),powerDbm=r.powerDbm[i];
      const noise=[r.components?.receiverNoiseDbm?.[i],r.components?.phaseNoiseDbm?.[i]].filter(Number.isFinite);
      if(!noise.length)throw Error('需要可追溯的底噪資料，請重新量測。');
      const floor=10*Math.log10(noise.reduce((sum,x)=>sum+10**(x/10),0));
      if(!Number.isFinite(powerDbm)||powerDbm-floor<10)throw Error(line.label+' 未高於模型底噪 10 dB；請調整量測條件。');
      return {label:line.label,frequencyHz:grid[i],powerDbm,noiseFloorDbm:floor};
    });
    const settings={...r.settings};delete settings.refLevelDbm;delete settings.scaleDb;
    const group=JSON.stringify({signature,mode,frequencyHz:source.frequencyHz,toneSpacingHz:mode==='two-tone'?source.toneSpacingHz:null,settings});
    return {captureId:JSON.stringify([group,r.metadata.seed,source.powerDbm]),group,mode,sourcePowerDbm:source.powerDbm,measurements,gainDb:measurements[0].powerDbm-source.powerDbm,settings};
  }
  function append(rows,row){
    if(rows.length>=40)throw Error('本組已達 40 筆，請匯出並清空後繼續。');
    if(rows.some(x=>x.captureId===row.captureId))throw Error('這次量測已記錄，請重新 Single。');
    if(rows.length&&rows[0].group!==row.group)throw Error('接線、頻率或接收器條件已改變，請匯出並清空後開始新一組。');
    if(rows.length&&row.sourcePowerDbm<=rows.at(-1).sourcePowerDbm)throw Error('請按輸入功率由低至高記錄；重測可先移除最後一筆。');
    return [...rows,row];
  }
  function summary(rows){
    const result={p1dbSourceDbm:null,iip3SourceDbm:null,note:'從低功率開始，保持接線與接收器條件不變。'};
    if(!rows.length)return result;
    const reference=rows[0].gainDb;
    if(rows[0].mode==='single'){
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i],da=reference-a.gainDb,db=reference-b.gainDb;
        if(da<1&&db>=1){result.p1dbSourceDbm=a.sourcePowerDbm+(b.sourcePowerDbm-a.sourcePowerDbm)*(1-da)/(db-da);break;}
      }
      result.note='1 dB 壓縮點以第一筆增益為參考，在來源設定平面插值。第一筆是否小訊號需自行確認；不是 DUT 校準後 P1dB。';
    }else{
      result.note='IP3 需至少三筆低驅動量測，確認主訊號約 1 dB/dB、IM3 約 3 dB/dB，且增益下降小於 0.5 dB。';
      if(rows.length<3)return result;
      let valid=true;
      for(let i=1;i<rows.length;i++){
        const a=rows[i-1],b=rows[i],dx=b.sourcePowerDbm-a.sourcePowerDbm;
        if(dx<1||Math.abs(reference-b.gainDb)>.5)valid=false;
        for(let k=0;k<4;k++){
          const slope=(b.measurements[k].powerDbm-a.measurements[k].powerDbm)/dx,target=k<2?1:3;
          if(Math.abs(slope-target)>.3)valid=false;
        }
      }
      if(valid){const r=rows.at(-1),m=r.measurements;result.iip3SourceDbm=r.sourcePowerDbm+((m[0].powerDbm-m[2].powerDbm)+(m[1].powerDbm-m[3].powerDbm))/4;result.note='來源平面 IP3 教學估計，兩側平均。接線損耗未去嵌入；進入壓縮後不再顯示。斜率允差 ±0.3 是教學判準。';}
    }
    return result;
  }
  function csv(rows){
    const quote=x=>'"'+String(x).replaceAll('"','""')+'"';
    return [['source_power_per_tone_dbm','mode','line','measured_hz','measured_dbm','model_noise_dbm','gain_drop_vs_first_db','capture_id','setup_signature'],...rows.flatMap(r=>r.measurements.map(m=>[r.sourcePowerDbm,r.mode,m.label,m.frequencyHz,m.powerDbm,m.noiseFloorDbm,rows[0].gainDb-r.gainDb,r.captureId,r.group]))].map(a=>a.map(quote).join(',')).join('\r\n');
  }
  const api={captureRow,append,summary,csv};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PowerStudyCore=api;
})(globalThis);
