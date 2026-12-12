// Each lesson has two measurements, verified from live state, and a concept check.
const near = (a,b,t=.2)=>Math.abs(a-b)<=t
export const order = ['filter','pad','splitter','amp','load','line','resonator','antenna','spectrum','mixer']
export const singles = ['load','antenna']
export const spectral = ['mixer','spectrum']
export const labels = {
  filter:['Low-pass filter','低通濾波器','SLP-450+','DC – 400 MHz'],
  pad:['Fixed attenuator','固定衰減器','VAT-10A+','10 dB · 50 Ω'],
  splitter:['Power splitter','功率分配器','ZFSC-2-1+','2 WAY · 50 Ω'],
  amp:['RF amplifier','射頻放大器','ZFL-500LN+','LNA · 15 V'],
  load:['Complex load','複數負載','R + jX','50 Ω REF'],
  line:['Transmission line','傳輸線','λ/4','TRANSFORMER'],
  resonator:['LC resonator','LC 諧振器','Series LC','TUNABLE'],
  antenna:['Dipole antenna','偶極天線','Dipole','THIN WIRE'],
  spectrum:['Spectrum analyzer','頻譜分析儀','Dual tone','RF SOURCE'],
  mixer:['Frequency mixer','混頻器','ADE-1+','LO +7 dBm']
}
export const paramNames = {
  extra:['Extra loss','附加損耗'], port:['Output port','輸出埠'], length:['Length','長度'], z0:['Line impedance','線路特性阻抗'],
  load:['Load resistance','負載電阻'],r:['Resistance','電阻'],x:['Reactance at 1 GHz','1 GHz 電抗'],f0:['Resonance','諧振頻率'],
  q:['Loaded Q','負載 Q 值'],loss:['Peak loss','峰值損耗'],diameter:['Wire diameter','導線直徑'],rf:['RF tone','射頻訊號'],
  lo:['Local oscillator','本地振盪器'],rbw:['Resolution BW','解析頻寬'],spacing:['Tone spacing','雙音間隔']
}
export function course(t) {
  return {
  filter:{
    concept:t('A low-pass filter lets low frequencies through. The transmission trace (S₂₁) shows how much signal reaches port 2.','低通濾波器讓低頻訊號通過。傳輸曲線（S₂₁）代表到達第 2 埠的訊號比例。'),
    steps:[
      [t('Find the cutoff','找出截止頻率'),t('Set the marker to 440 MHz. Look for a drop of about 3 dB, where roughly half the power gets through.','將標記移到 440 MHz。觀察約 3 dB 的下降，這代表約一半的功率通過。'),s=>near(s.freq,440,1),t('At 440 MHz the typical loss is 2.84 dB. About 52% of the input power passes.','440 MHz 的典型損耗為 2.84 dB，約有 52% 的輸入功率通過。')],
      [t('Block a higher tone','阻擋較高頻率'),t('Move the marker to 580 MHz in the stopband. Compare the reading with the cutoff.','將標記移到阻帶內的 580 MHz，與截止點比較。'),s=>near(s.freq,580,1),t('At 580 MHz the loss is 33.47 dB. Only about 0.045% of the power gets through.','580 MHz 時的損耗為 33.47 dB，只有約 0.045% 的功率通過。')]],
    quiz:[t('Which tone passes most easily?','哪個頻率最容易通過？'),['400 MHz','580 MHz','750 MHz'],0,t('400 MHz is still in the passband. At this point the table lists only 0.63 dB of loss.','400 MHz 仍在通帶內，表列損耗只有 0.63 dB。')],
    quick:[400,440,580,750], formula:'P₂ / P₁ = 10^(S₂₁[dB] / 10)'
  },
  pad:{
    concept:t('An attenuator reduces signal power by a known ratio. A 10 dB loss leaves one tenth of the input power.','衰減器按已知比例降低訊號功率。損耗 10 dB 時，輸出是輸入的十分之一。'),
    steps:[[t('Cascade two pads','串聯兩個衰減器'),t('Keep the input at 0 dBm and marker at 1 GHz. Add 10 dB of extra loss to the fixed pad.','輸入設為 0 dBm，標記設為 1 GHz。再增加 10 dB 損耗。'),s=>s.power===0&&s.params.extra===10&&near(s.freq,1000,1),t('The real pad loses 10.08 dB here. With the ideal pad added, the output is −20.08 dBm.','實際衰減器損耗 10.08 dB。加上理想衰減器後，輸出為 −20.08 dBm。')],
    [t('Change the input','改變輸入'),t('Keep both pads in place and reduce source power to −10 dBm. Watch output power and S₂₁ separately.','保持額外 10 dB 的損耗，將訊號源降至 −10 dBm。分別觀察輸出與 S₂₁。'),s=>s.params.extra===10&&s.power===-10,t('The output follows the input. The ratio stays fixed at a given frequency.','輸出隨輸入變化。同一頻率下，兩者比例保持固定。')]],
    quiz:[t('What does 0 dBm mean?','0 dBm 是多少功率？'),['0 W','1 mW','1 W'],1,t('dBm measures power relative to 1 mW. A ratio of one has a logarithm of zero.','dBm 以 1 mW 為基準。比例為 1 時，對數為零。')],
    quick:[100,1000,3000,6000],formula:'Pout [dBm] = Pin [dBm] − loss [dB]'
  },
  splitter:{
    concept:t('A two-way splitter shares input power between two loads. Both outputs see 50 Ω, including the one you are not measuring.','二路分配器將功率分配到兩個負載。兩個輸出都接上 50 Ω 負載。'),
    steps:[[t('Compare the branches','比較兩個輸出'),t('At 250 MHz switch the measurement from output 1 to output 2. Read both power levels.','在 250 MHz 將量測切換至輸出 2，讀取兩路功率。'),s=>s.params.port===2&&near(s.freq,250),t('At 250 MHz the two paths differ by just 0.02 dB.','在 250 MHz 兩路只相差 0.02 dB。')],
      [t('Measure at the upper edge','量測頻段上緣'),t('Keep output 2 selected and move to 500 MHz. Check the extra loss beyond an ideal split.','選擇輸出 2 並移到 500 MHz，查看超過理想分配的額外損耗。'),s=>s.params.port===2&&near(s.freq,500),t('The total loss is 3.52 dB. About 0.51 dB is excess loss.','總損耗為 3.52 dB，額外損耗約為 0.51 dB。')]],
    quiz:[t('What loss does each ideal equal branch show?','理想等功率分配的每路損耗是多少？'),['0 dB','6.02 dB','3.01 dB'],2,t('One half of the power is 10 log₁₀(0.5) ≈ −3.01 dB.','功率減半為 10 log₁₀(0.5) ≈ −3.01 dB。')],
    quick:[20,100,250,500],formula:'Excess loss = path loss − 10 log₁₀(2)'
  },
  amp:{
    concept:t('An amplifier draws DC power to boost a signal. At high drive, the gain starts to fall. This is compression.','放大器消耗直流電以增強訊號。當輸入太強，增益會下降，這稱為壓縮。'),
    steps:[[t('Find 1 dB compression','找出 1 dB 壓縮點'),t('At 200 MHz raise source power to about −19.5 dBm. Aim for 1 dB of compression.','在 200 MHz 將輸入提高至約 −19.5 dBm，讓壓縮量達到 1 dB。'),(s,r)=>near(s.freq,200,1)&&near(r.compression,1,.08),t('The gain has dropped by 1 dB from its small-signal value. The output is about +7.7 dBm.','增益比小訊號低了 1 dB，輸出約為 +7.7 dBm。')],
    [t('Recover linear gain','回復線性增益'),t('Reduce the drive to −35 dBm or lower and watch the gain recover.','將輸入降低至 −35 dBm 或以下，觀察增益回復。'),(s,r)=>s.power<=-35&&r.compression<.01,t('At low drive, doubling input power nearly doubles output power.','小訊號下，輸入功率加倍，輸出功率也幾乎加倍。')]],
    quiz:[t('Which reading marks compression?','哪個現象代表壓縮？'),[t('Falling gain','增益下降'),t('Rising gain','增益上升'),t('Zero reflection','零反射')],0,t('The output can still rise while the ratio of output to input falls.','輸出仍可能上升，但輸出與輸入的比值下降。')],
    quick:[5.4,192.4,200,500],formula:'IP₁dB = OP₁dB − Gsmall + 1 dB'
  },
  load:{
    concept:t('An impedance mismatch sends power back to the source. The center of a 50 Ω Smith chart represents a perfect match.','阻抗不匹配時，部分功率會反射回訊號源。50 Ω 史密斯圖的中心代表完全匹配。'),
    steps:[[t('Remove the reactance','消除電抗'),t('Select Smith and set reactance to 0 Ω with resistance at 100 Ω. Find the point on the horizontal axis.','選擇史密斯圖，將電抗設為 0 Ω，電阻設為 100 Ω。觀察水平軸上的點。'),s=>s.metric==='smith'&&s.params.x===0&&s.params.r===100,t('A real 100 Ω load has Γ = 1/3, so one ninth of the power is reflected.','100 Ω 純電阻的 Γ = 1/3，因此有九分之一功率反射。')],
      [t('Reach the center','移到中心'),t('Set resistance to 50 Ω and keep reactance at 0 Ω. Watch S₁₁ reach the display floor.','電阻設為 50 Ω，電抗保持 0 Ω。觀察 S₁₁ 降至顯示下限。'),s=>s.params.r===50&&s.params.x===0,t('At a perfect match the reflected wave vanishes. S₁₁ in dB tends to −∞.','完全匹配時反射波消失，S₁₁ 的分貝值趨近負無限。')]],
    quiz:[t('What is the VSWR of a perfect match?','完全匹配的駐波比是多少？'),['0','1','∞'],1,t('With no reflection, maximum and minimum voltage are equal.','沒有反射時，最大電壓與最小電壓相等。')],
    quick:[100,500,1000,2000],formula:'Γ = (Z − 50 Ω) / (Z + 50 Ω)'
  },
  line:{
    concept:t('A quarter-wave line transforms the load seen at its input. Here the wave travels at 200 million meters per second.','四分之一波長傳輸線會轉換輸入端所見的阻抗。此處波速為每秒兩億公尺。'),
    steps:[[t('Match a 100 Ω load','匹配 100 Ω 負載'),t('At 1 GHz keep length at 50 mm and load at 100 Ω. Set line impedance to 70.7 Ω. Watch the reflection dip.','在 1 GHz 設定長度 50 mm、負載 100 Ω。將線路阻抗設為 70.7 Ω，查看反射谷。'),(s,r)=>near(s.freq,1000,1)&&s.params.load===100&&s.params.length===50&&r.s11<-50,t('At a quarter wavelength the input is Z₀² / ZL. Here it is almost exactly 50 Ω.','四分之一波長時，輸入阻抗為 Z₀² / ZL，此處接近 50 Ω。')],
    [t('Double the length','長度加倍'),t('Keep the 1 GHz marker and 100 Ω load. Extend the line to 100 mm, half a wavelength.','維持 1 GHz 與 100 Ω 負載。將線路加長至 100 mm，即半個波長。'),s=>near(s.freq,1000,1)&&s.params.length===100&&s.params.load===100,t('A lossless half-wave line repeats the load impedance at the input.','無損半波長傳輸線的輸入阻抗等於負載阻抗。')]],
    quiz:[t('At half the frequency, how long is a quarter wave?','頻率減半時，四分之一波長為多少？'),['25 mm','50 mm','100 mm'],2,t('Wavelength equals propagation speed divided by frequency.','波長等於傳播速度除以頻率。')],
    quick:[500,1000,1500,2000],formula:'λ = v / f     ·     Z₀ = √(Zsource × Zload)'
  },
  resonator:{
    concept:t('Inductance and capacitance cancel their reactance at resonance. A higher loaded Q makes the passband narrower.','諧振時電感與電容的電抗互相抵消。負載 Q 值越大，通帶越窄。'),
    steps:[[t('Narrow the passband','縮小通帶'),t('Set the resonant frequency to 2400 MHz and increase loaded Q to 40. Look at the bandwidth.','將諧振頻率設為 2400 MHz，負載 Q 值增加至 40，查看頻寬。'),s=>s.params.f0===2400&&s.params.q===40,t('2400 MHz divided by 40 gives a 60 MHz half-power bandwidth.','2400 MHz 除以 40，得到 60 MHz 的半功率頻寬。')],
    [t('Locate the upper edge','尋找通帶上緣'),t('Keep those settings and move the marker near 2430 MHz. Aim for 3 dB below the peak.','保留設定並將標記移到約 2430 MHz，找出比峰值低 3 dB 的點。'),(s,r)=>s.params.q===40&&s.params.f0===2400&&s.freq>2400&&near(r.s21+s.params.loss,-3,.16),t('At half power the trace is about 3 dB below its peak, including any peak insertion loss.','半功率點的讀值比峰值低約 3 dB，峰值本身已含插入損耗。')]],
    quiz:[t('What happens when Q doubles at a fixed center frequency?','中心頻率固定時，Q 加倍會怎樣？'),[t('Bandwidth halves','頻寬減半'),t('Bandwidth doubles','頻寬加倍'),t('No change','沒有變化')],0,t('The loaded Q is the ratio of resonant frequency to half-power bandwidth.','負載 Q 等於諧振頻率除以半功率頻寬。')],
    quick:[1800,2370,2400,2430],formula:'BW₃dB = f₀ / Q'
  },
  antenna:{
    concept:t('A dipole converts a guided signal into radiation. Its input match depends on its electrical length and wire thickness.','偶極天線將傳導訊號轉成輻射。輸入匹配取決於電氣長度和導線粗細。'),
    steps:[[t('Tune a dipole','調整偶極天線'),t('At 2400 MHz try shortening the dipole to around 58.5 mm. Aim for S₁₁ below −18 dB.','在 2400 MHz 將天線縮短至約 58.5 mm，找出 S₁₁ 低於 −18 dB 的設定。'),(s,r)=>near(s.freq,2400,1)&&r.s11<-18,t('Less than 1.6% of incident power reflects. The match alone cannot tell you antenna gain.','反射功率低於入射功率的 1.6%。僅看匹配無法確定天線增益。')],
    [t('Shift the resonance','移動諧振點'),t('Extend the dipole to 68 mm and find a dip below −12 dB between 1950 and 2200 MHz.','將天線加長至 68 mm，在 1950 至 2200 MHz 尋找低於 −12 dB 的谷點。'),(s,r)=>s.params.length===68&&s.freq>=1950&&s.freq<=2200&&r.s11<-12,t('Longer elements generally resonate at lower frequencies.','較長的天線通常在較低的頻率諧振。')]],
    quiz:[t('What can S₁₁ alone tell you?','只看 S₁₁ 可以知道什麼？'),[t('Radiation efficiency','輻射效率'),t('Fraction reflected','反射比例'),t('Peak gain','峰值增益')],1,t('Accepted power can be radiated or dissipated. A good match by itself does not prove efficient radiation.','被接受的功率可能輻射，也可能被耗散。良好的匹配無法證明輻射效率。')],
    quick:[2000,2100,2400,2600],formula:'Reflected fraction = |Γ|²'
  },
  spectrum:{
    concept:t('A spectrum analyzer separates tones by frequency. Its resolution bandwidth (RBW) sets how much spectrum each reading collects.','頻譜分析儀按頻率分辨訊號。解析頻寬（RBW）決定每個讀值涵蓋多少頻譜。'),
    steps:[[t('Separate two tones','分辨兩個訊號'),t('Narrow RBW to 1 MHz with the tones 5 MHz apart. Watch the valley between the peaks.','將雙音間距設為 5 MHz，再把 RBW 縮小到 1 MHz，觀察兩個峰值之間的谷底。'),s=>s.params.rbw===1&&s.params.spacing===5,t('A narrower filter resolves nearby signals and collects less thermal noise.','濾波器越窄，越容易分辨相近訊號，收集的熱雜訊也越少。')],
      [t('Measure the weaker tone','量測較弱的訊號'),t('Keep RBW at 1 MHz. Place the marker on the second peak, one tone spacing above the first.','維持 1 MHz RBW。將標記移到第二個峰值，位置為第一頻率加上雙音間距。'),s=>s.params.rbw===1&&s.params.spacing>=3&&near(s.freq,s.params.rf+s.params.spacing,.1),t('The second tone is 6 dB down, about a quarter of the power.','第二個訊號低 6 dB，功率約為四分之一。')]],
    quiz:[t('Halving RBW changes white noise power by roughly…','RBW 減半時，白雜訊功率約改變多少？'),['+3 dB','0 dB','−3 dB'],2,t('White noise power is proportional to noise bandwidth.','白雜訊功率與雜訊頻寬成正比。')],
    quick:[920,925,930,935],formula:'N = k T B × F'
  },
  mixer:{
    concept:t('A mixer multiplies the radio signal (RF) by a local oscillator (LO). Look for the sum and difference frequencies.','混頻器將射頻（RF）與本地振盪器（LO）相乘。試找出和頻與差頻。'),
    steps:[[t('Find the sum','找出和頻'),t('Set RF to 100 MHz and LO to 130 MHz. Move the marker to their sum.','將 RF 設為 100 MHz、LO 設為 130 MHz，將標記移到兩者的和頻。'),s=>s.params.rf===100&&s.params.lo===130&&near(s.freq,230,.2),t('The 230 MHz peak is the sum product. Its amplitude here uses an idealized mixer.','230 MHz 的峰是和頻，此處振幅採用理想化模型。')],
    [t('Retune the oscillator','改變本地振盪器'),t('Raise LO to 150 MHz. Keep RF at 100 MHz and find the lower product.','將 LO 提高至 150 MHz，保持 RF 在 100 MHz，找出較低的混頻訊號。'),s=>s.params.lo===150&&s.params.rf===100&&near(s.freq,50,.2),t('The difference is now 50 MHz. Small extra peaks represent leakage.','差頻現在是 50 MHz。較小的額外峰值代表洩漏。')]],
    quiz:[t('What does conversion loss describe?','轉換損耗代表什麼？'),[t('RF to desired output power loss','射頻到所需輸出的功率損耗'),t('Difference in frequencies','頻率之差'),t('DC supply current','直流電源電流')],0,t('Conversion loss compares input RF power and the power delivered to the selected mixing product.','轉換損耗比較輸入射頻功率和指定混頻產物的輸出功率。')],
    quick:[30,50,100,230],formula:'fIF = |fLO − fRF|'
  }}
}
