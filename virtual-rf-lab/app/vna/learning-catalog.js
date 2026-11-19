/* Original practical lessons for the existing simulation models.
 * Course names and links identify prerequisites; no course media, assignment
 * answers or learner progress are bundled here. Instrument presets are applied
 * by the interface, and every measurement still requires an explicit capture.
 */
(function (root) {
  "use strict";
  const courseUrl = "https://www.coursera.org/learn/rfmicrowave-design---s-parameter-analysis";
  const enaData = { label: "Keysight E5063A Datasheet", url: "https://www.keysight.com/content/dam/keysight/en/doc/ungate/data-sheets/5991-3615.pdf" };
  const enaManual = { label: "E5063A User / Programming Manual", url: "https://helpfiles.keysight.com/csg/e5063a/home.htm" };
  const saData = { label: "RIGOL RSA3000 Datasheet", url: "https://download.rigol.com/en/Manual/Spectrum%20Analyzer/RSA3000/RSA3000_Datasheet_EN.pdf" };
  const saManual = { label: "RSA3000 User Guide", url: "https://download.rigol.com/en/Manual/Spectrum%20Analyzer/RSA3000/RSA3000_UserGuide_EN.pdf" };
  const courseRef = { label: "Coursera 課程公開目錄", url: courseUrl };
  const catalog = {
    version: 1,
    course: {
      title: "RF/Microwave Design - S-parameter Analysis",
      url: courseUrl,
      provider: "Coursera",
      modules: [
        { title: "Fundamentals of S-Parameters and RF Behavior", scope: "Module 1：反射、傳輸、複數 S 參數與 Smith Chart。", labMapping: "E5063A 的四個 S 參數、Smith 判讀、校準與量測紀錄。", limit: "本實驗用原創 1–3 GHz 放大器練習；原課 HOL 1 的資料與題目仍以課程原件為準。" },
        { title: "S-Parameter Applications in RF/Microwave Design", scope: "Module 2：阻抗匹配、增益與穩定性。", labMapping: "先比較放大器 A/B 的增益與匹配；L-C 網路及 K、|Δ| 計算列為後續模型。", limit: "目前 A/B 比較不能取代 3.6 GHz 的 MatchCalc 作業，也不判定無條件穩定。" },
        { title: "Advanced Insights and Wideband Considerations", scope: "Module 3：寬頻響應、CST 模擬與實際量測考量。", labMapping: "用 IFBW、校準溫漂及 SA 接收器實驗理解量測限制；寬頻 EM 資料分析留待擴充。", limit: "目前不是 CST 求解器；沒有替代 2–6 GHz FR4 模型或 3–5 GHz 期末資料。" }
      ],
      boundary: "這些是獨立的原創實作練習，可配合公開課程目錄理解相關概念。課程原件與評量以課程提供者為準；本實驗室不提供官方作業資料，也不記錄課程完成狀態。"
    },
    models: [
      {
        id: "e5063a-265",
        title: "Keysight E5063A ENA",
        subtitle: "Option 265 · 雙埠 · 6.5 GHz",
        description: "六個實驗，從四個 S 參數走到噪聲與校準溫漂。實機規格範圍為 100 kHz–6.5 GHz；本組原創放大器只在 1–3 GHz 使用。前三課先用理想參考核對讀值，後三課加入接收器與校準模型。",
        lessons: [
          {
            id: "sparameters", title: "01 · 量到的四個 S 參數是什麼？", duration: "20–30 分鐘",
            question: "同一顆放大器，為什麼前向有增益，反向卻幾乎沒有訊號？",
            prerequisites: ["知道 dB 表示比值、dBm 表示功率。", "能分辨端口 1、端口 2，以及入射與出射方向。"],
            courseMapping: "Module 1 的 S 參數定義與端口方向。",
            setup: "放大器 A；1–3 GHz、201 點、−20 dBm、IFBW 1 kHz、理想參考、M1 = 2 GHz。啟動只準備設定，尚未量測。",
            steps: [
              "在 Sweep Setup 核對放大器 A、Start 1、Stop 3 與 201 Points，按 Single，等待回到 HOLD。",
              "拖動 M1，觀察 S11、S21、S12、S22 共用同一頻率；回到 2 GHz。",
              "按 Meas / Format，依次選 Active Trace 的 S21、S12，使用 Log Mag · dB 比較前向與反向。",
              "切到 S11、S22 的 Smith · R + jX；指出哪個是輸入反射、哪個是輸出反射。",
              "到 Save / Recall 按匯出 S2P，並儲存 Session；把頻段、參考阻抗和模型名稱寫入實驗紀錄。"
            ],
            prediction: "先畫出 P1 激勵與 P2 激勵的兩種方向，寫下每次會得到哪兩個 S 參數。",
            observations: ["2 GHz 的 S21 與 S12 各為多少 dB？", "改 M1 時，哪些曲線顯示反射、哪些顯示傳輸？", "S11 轉阻抗時，另一個端口需要什麼終端條件？"],
            explain: "用自己的話說明 S 的第一個索引與第二個索引，再解釋為何不能把 S21 直接當作輸入阻抗。",
            expected: "理想 A 在 2 GHz：S21 = 20 dB、S12 = −40 dB，反向隔離為 40 dB。S11/S22 是反射係數；轉阻抗時假設另一埠匹配於 50 Ω。",
            limitations: "這是原創小訊號放大器，沒有壓縮、諧波或偏壓變化。理想參考用於理解數學，沒有宣稱真機可得到完全相同的讀值。",
            launch: { target: "vna", preset: "sparameters" }, references: [courseRef, enaManual]
          },
          {
            id: "smith", title: "02 · 從 Smith Chart 讀出阻抗", duration: "25–35 分鐘",
            question: "Smith 圖上的一個點，如何同時告訴你阻抗、反射功率與匹配程度？",
            prerequisites: ["完成四個 S 參數實驗。", "複數阻抗 Z = R + jX；反射功率比例為 |Γ|²。"],
            courseMapping: "Module 1 的 Smith Chart、反射係數與阻抗。",
            setup: "放大器 A；1–3 GHz、201 點、−20 dBm、理想參考；S11 使用 Smith 格式。",
            steps: [
              "按 Single，待 HOLD 後按 Meas / Format，選 Tr1 · S11 與 Smith · R + jX。",
              "按 Marker，把 M1 Frequency 設為 2 GHz；記錄 Zin、RL 與 VSWR。",
              "由圖形判斷點在上半部還是下半部，再用顯示的 jX 符號核對。",
              "用 M1 分別查看 1.5、2、2.5 GHz，記錄阻抗與 return loss，不把不同頻率混成同一讀值。",
              "改看 Tr4 · S22，對照輸出匹配；以匯出 S2P 和儲存 Session 保留來源。"
            ],
            prediction: "先算 |Γ| = 0.2 時反射功率佔多少，再預測相位為 −60° 的點位於 Smith 圖哪一半。",
            observations: ["2 GHz 的實部 R 和虛部 X。", "同一 marker 的 RL、VSWR 與反射功率比例。", "三個頻率的移動方向，以及輸入／輸出兩個端口的差別。"],
            explain: "把 Γ、Z、RL、VSWR 串成一段解釋，並說明為什麼負電抗不能唯一證明放大器內部有某一顆電容。",
            expected: "理想 A 在 2 GHz：S11 = 0.2∠−60°；Zin ≈ 57.14 − j20.62 Ω；RL ≈ 13.98 dB；VSWR = 1.50；反射功率比例為 4%。",
            limitations: "Smith 圖顯示指定頻率、參考面與 50 Ω 終端條件下的端口行為。本課不重建元件內部電路，也未匯入 Coursera 的原始資料。",
            launch: { target: "vna", preset: "smith" }, references: [courseRef, enaManual]
          },
          {
            id: "gain-match", title: "03 · 更高增益，匹配也更好嗎？", duration: "20–30 分鐘",
            question: "只看 S21 最大，就足夠選出適合的放大器嗎？",
            prerequisites: ["能讀 S21 dB、S11 return loss 與 VSWR。", "知道每次改 DUT 後必須重新 Single。"],
            courseMapping: "Module 2 的增益與匹配概念；本課尚未設計匹配網路。",
            setup: "A/B 兩個原創放大器；固定 1–3 GHz、201 點、−20 dBm、理想參考，使用同一個 2 GHz marker。",
            steps: [
              "量測 A：按 Single，將 M1 設為 2 GHz，記下 S21、S11 RL 和 VSWR。",
              "按 Save / Recall → Data → Memory · 保留比較，保存 A 的曲線。",
              "回 Sweep Setup，DUT 選 B · 26 dB / 輸入匹配較差，再按 Single。",
              "在同一 marker 比較 B 與 Memory；同時看 S21 和 S11，不只看較高的線。",
              "分別保存 A/B 的數值與 B 的 Session，寫一個帶數值的選擇理由。"
            ],
            prediction: "先寫下若目標同時要求高增益與小反射，你需要比較哪兩類數據。",
            observations: ["A/B 在 2 GHz 的增益差。", "A/B 的 S11 return loss 與 VSWR。", "哪個需求支持選 A，哪個需求支持選 B？"],
            explain: "說明為何更高 S21 不足以證明更好的輸入匹配，也不能直接證明低 noise figure 或無條件穩定。",
            expected: "2 GHz 理想值：A 為 20 dB、RL 13.98 dB、VSWR 1.50；B 為 26 dB、RL 約 5.19 dB、VSWR 約 3.44。B 在這組例子多 6 dB 增益，但反射較大。",
            limitations: "A/B 是刻意設定的教學比較，不代表所有放大器都遵循這種取捨。沒有 L-C 匹配器、K/|Δ|、noise figure 或非線性模型；不能當作 HOL 2 的 3.6 GHz 設計結果。",
            launch: { target: "vna", preset: "gain-match" }, references: [courseRef, enaData]
          },
          {
            id: "calibration", title: "04 · 七次標準件量測，校準改了什麼？", duration: "30–45 分鐘",
            question: "曲線變漂亮就代表校準有效嗎？你會用什麼證據核對？",
            prerequisites: ["知道反射與傳輸的區別。", "能保存 Memory，分清目前設定與已捕獲資料。"],
            courseMapping: "Module 1 的端口與 S 參數，延伸至 Module 3 的量測誤差；這是本實驗室的操作配套。",
            setup: "放大器 A；1–3 GHz、201 點、−20 dBm、IFBW 1 kHz；SPEC 接收器、23°C、暖機 90 分鐘、未校準。",
            steps: [
              "先按 Single 取得未校準曲線，再按 Save / Recall → Data → Memory 保存比較。",
              "按 Cal → 開始新的校準；依序選端口 1 的 Open、Short、Load，每接一件都按 Measure 已接標準件。",
              "用相同步驟量端口 2 的 Open、Short、Load，再接 Thru 並 Measure；確認累積 7/7。",
              "按 Done / Apply，再按接回 Amplifier，最後 Single，與未校準 Memory 比較。",
              "切換 Error Correction ON，分別在關閉與開啟後重新 Single，核對曲線是否有預期的改變。",
              "以 Error Correction ON 的新量測結束，儲存 Session，記下校準溫度、虛擬個體和掃頻條件。"
            ],
            prediction: "分別寫出 Open、Short、Load 與 Thru 為校準提供哪一類已知行為。",
            observations: ["未校準、校正關閉、校正開啟三種讀值。", "7/7 完成、校準狀態與量測是否來自同一設定。", "校準後 2 GHz 的增益和輸入匹配是否接近理想參考。"],
            explain: "解釋哪些可重複誤差能由這套標準件資料修正，為什麼隨機噪聲仍會留下。",
            expected: "同溫度、同個體的校準可移除此模型內可求解的誤差。A 的新量測應接近 S21 20 dB、RL 13.98 dB 與 Zin 57.14 − j20.62 Ω，並保留每次不同的噪聲。",
            limitations: "七步教學校準使用理想標準件與八個耦合誤差係數；不是原廠完整 12-term SOLT。未模擬校準件寄生、重接誤差或真機校準不確定度。",
            launch: { target: "vna", preset: "calibration" }, references: [enaManual, enaData]
          },
          {
            id: "ifbw", title: "05 · 用 IFBW 找回弱小的 S12", duration: "25–35 分鐘",
            question: "為什麼 S21 看起來很穩，微弱的 S12 卻會抖動？",
            prerequisites: ["完成四個 S 參數與 Memory 操作。", "知道隨機噪聲與固定誤差不同。"],
            courseMapping: "Module 3 的量測與寬頻考量延伸；本課使用 1.99–2.01 GHz 的局部掃頻。",
            setup: "A；1.99–2.01 GHz、201 點、−20 dBm、70 kHz IFBW；SPEC/Typical、23°C、90 分鐘，Averaging OFF，S12 為 active trace。",
            steps: [
              "按 Single，觀察 S12 的起伏與下方接收器誤差預算。",
              "按 Save / Recall → Data → Memory 保存 70 kHz 曲線。",
              "按 Avg，將 IF Bandwidth 改為 10 Hz，再 Single；比較新曲線、Memory 與掃頻時間。",
              "在 Avg 勾選 Averaging ON，設 Average Factor 16 並勾選 Average Trigger，再 Single，等待平均完成。",
              "記錄三種條件的起伏與量測時間，儲存 Session；分清底噪預算與實際單次 S12 讀值。"
            ],
            prediction: "在操作前預測：IFBW 縮小、平均次數增加，分別會如何影響隨機噪聲和等待時間？",
            observations: ["70 kHz 與 10 Hz 的接收器底噪。", "弱 S12 的起伏是否降低；Memory 是否仍顯示原捕獲資料。", "16 次複數平均後，哪些起伏減少，哪些固定偏差仍在。"],
            explain: "說明降低 IFBW 與多次平均的代價，並解釋為何平均不能代替校準或移除固定溫漂。",
            expected: "底噪模型從 70 kHz 的約 −78.55 dBm 降至 10 Hz 的 −117.00 dBm；相對 −20 dBm 激勵為約 −58.55 dB 與 −97.00 dB。S12 應較平滑；平均只降低獨立隨機項，不保證每一個點恰好等於理想 −40 dB。",
            limitations: "−127 dBm @ 1 Hz 是共用規格錨點。Trace noise 的其他 IFBW 形狀與剩餘乘性噪聲平台是明示假設；此預算不是完整量測不確定度。掃頻時間也是教學估算。",
            launch: { target: "vna", preset: "ifbw" }, references: [enaData, { label: "E5063A：擴展動態範圍", url: "https://helpfiles.keysight.com/csg/e5063a/measurement/optimizing_measurements/expanding_the_dynamic_range.htm" }]
          },
          {
            id: "temperature", title: "06 · 換了溫度，舊校準還夠嗎？", duration: "35–45 分鐘",
            question: "在 23°C 校準後搬到 33°C，增益、相位和 Smith 點會一起改變嗎？",
            prerequisites: ["完成七步校準實驗。", "能分清當前溫度與校準時的溫度。"],
            courseMapping: "Module 3 的實際量測與優化延伸；儀器 tracking 溫漂操作練習。",
            setup: "A；1–3 GHz、201 點、−20 dBm、IFBW 10 Hz、SPEC/Typical、23°C、90 分鐘、虛擬個體 42。啟動後準備新的 0/7 校準。",
            steps: [
              "在 Cal 依次接兩埠 Open、Short、Load 及 Thru，每次按 Measure，完成 7/7 後 Done / Apply。",
              "按接回 Amplifier → Single，再按 Save / Recall → Data → Memory 保存 23°C 量測。",
              "將儀器環境溫度改為 33°C，保持個體 42，再 Single；比較 S21、相位、Smith 點與校準溫差提示。",
              "記錄相對 Memory 的振幅和相位差，分清固定 tracking 漂移與每次噪聲。",
              "保持 33°C，按 Cal → 開始新的校準，重做全部七個標準件，再 Done / Apply → 接回 Amplifier。",
              "再 Single，比較重新校準後的殘差；保存 Session，同時保留 33°C 超出一般規格溫度條件的說明。"
            ],
            prediction: "寫下升溫後仍沿用舊校準可能留下的誤差，再預測在新溫度重新校準會改善什麼。",
            observations: ["23°C 基準、33°C 舊校準、33°C 新校準三次捕獲。", "Memory 差值中的振幅、相位與 Smith 位置。", "重新校準後哪些警示消失，哪些規格條件提示仍應保留。"],
            explain: "用一個讀值說明：重新校準可減少模型內的 tracking 誤差，卻不能把 33°C 改成原廠規格的 23 ± 5°C。",
            expected: "固定個體 42 的溫漂可重現。33°C 沿用 23°C 校準時有 tracking 殘差；在 33°C 重校後，A 的增益與阻抗應重新接近理想值，仍有噪聲。33°C 的規格溫度提示應持續顯示。",
            limitations: "原廠典型係數約束模型幅度；每個虛擬個體的方向與線性溫漂形狀是選定假設。只改儀器 tracking，不改 DUT 或線纜；暖機不足只提示，不捏造暖機曲線。",
            launch: { target: "vna", preset: "temperature" }, references: [enaData, enaManual]
          }
        ]
      },
      {
        id: "rsa3030n-pa",
        title: "RIGOL RSA3030N",
        subtitle: "RSA3000-PA · GPSA · 9 kHz–3 GHz",
        description: "三個實驗練習輸入功率、接收器相位噪聲與頻率基準。訊號由 3D 桌面的 Generic CW source 經放大器 A 輸入；SG 尚未對應真實型號，亦不帶自身相位噪聲。",
        lessons: [
          {
            id: "sa-level", title: "01 · 從輸入功率走到頻譜讀值", duration: "20–30 分鐘",
            question: "−30 dBm 經過 20 dB 放大器，SA 的 Peak 應該顯示多少？",
            prerequisites: ["知道 dBm 與增益 dB 如何相加。", "知道 Stop 保留舊量測，改訊號後需要重新 Single。"],
            courseMapping: "Module 1 的傳輸與功率延伸；SA 是實驗室補充，不是 S 參數的替代量測。",
            setup: "Generic SG → A → RSA3030N；SG 2 GHz、−30 dBm、RF OFF；SA Center 2 GHz、Span 100 MHz、RBW 100 kHz、Positive Peak。",
            steps: [
              "核對 SA 上方接線路徑與 SG 2 GHz、−30 dBm；啟動後輸出仍為 OFF。",
              "按 SG RF OFF 開啟虛擬源，再按 Single → Peak，記錄峰值功率。",
              "將 SG Power 改成 −40 dBm，再 Single → Peak，比較前後差值。",
              "按 AMPT，取消 Attenuation Auto，將 Input Att 改為 20 dB，再 Single；分別觀察強訊號功率與底噪。",
              "按匯出 Trace CSV 保存數據，記下來源功率、Att、RBW 與 detector。",
              "按 SG RF ON 關閉虛擬源，再 Single；確認新曲線沒有載波，最後按 Stop。"
            ],
            prediction: "先計算 −30 dBm + 20 dB，並預測 SG 降低 10 dB 後 SA 讀值的差。",
            observations: ["兩個 SG 功率下的 Peak dBm。", "增大輸入衰減後，強載波讀值與接收器底噪的不同反應。", "RF OFF 後重新捕獲的噪聲曲線，與停留的歷史曲線有何不同。"],
            explain: "說明為什麼 SA 輸入衰減變大後，經輸入端校正的強載波讀值不應直接再減去同樣的 dB。",
            expected: "2 GHz 的理想鏈路中，SG −30 dBm 經 A 後為 SA 輸入 −10 dBm；SG −40 dBm 時為 −20 dBm。Peak 應接近這些值。增加 Att 主要抬高輸入端等效接收器噪聲；RF OFF 並重掃後仍有噪聲。",
            limitations: "鏈路、線纜和 DUT 為理想小訊號模型，沒有過載或壓縮。SA 不提供此鏈路的複數 S 參數。Detailed VNA 的校準狀態不會自動帶入 3D 桌面。",
            launch: { target: "sa", preset: "sa-level" }, references: [saManual, saData]
          },
          {
            id: "sa-pn", title: "02 · 載波旁邊的裙帶從哪裡來？", duration: "25–35 分鐘",
            question: "理想單音進入 SA，為什麼離開峰值後還能看到相位噪聲裙帶？",
            prerequisites: ["完成 SA 功率實驗。", "知道 dBc/Hz 是相對載波的每 Hz 噪聲密度，不是直接的 dBm。"],
            courseMapping: "Module 3 的量測限制延伸；這是本實驗室補充的接收器實驗。",
            setup: "2 GHz 單音、−30 dBm SG、放大器 A；SA Span 2 MHz、RBW/VBW 1 kHz、RMS detector、25°C、40 分鐘暖機、環境穩定 2 小時，顯示平均噪聲分量。",
            steps: [
              "開啟 SG RF，按 Single；查看載波兩側及顯示平均噪聲分量的虛線。",
              "取消 SA 本振相位噪聲，再 Single，記錄裙帶與底噪的差異。",
              "重新勾選 SA 本振相位噪聲，再 Single；在 Marker 將頻率設為 2.0001 GHz，查看約 100 kHz 偏移位置。",
              "把 SG Power 降至 −40 dBm，保持 SA 設定，再 Single；比較相位噪聲分量與接收器底噪。",
              "匯出 Trace CSV 或保存 SA Session，記錄 PN 開關及跨載波假設。",
              "關閉 SG RF，再 Single，確認載波與其相位噪聲貢獻消失，最後 Stop。"
            ],
            prediction: "預測把載波功率降低 10 dB 時，相位噪聲分量與獨立接收器底噪是否都會一起下降。",
            observations: ["PN 開／關後，載波外側曲線有什麼變化。", "降低 SG 功率時，哪條平均分量會隨之變化。", "虛線平均分量與帶隨機起伏的實際 detector 曲線是否完全相同。"],
            explain: "用自己的話區分 DANL 與載波引起的相位噪聲，並解釋為何不能把 −102 dBc/Hz 直接寫成 −102 dBm。",
            expected: "PN 開啟時，模型在指定偏移區間加入與載波功率有關的裙帶；降低載波會降低該平均分量。RF OFF 後載波與裙帶都消失，接收器噪聲仍在。實際每個 trace 點有隨機起伏。",
            limitations: "官方 PN 典型數據條件為 500 MHz、20–30°C、1 kHz–1 MHz 偏移；本課在 2 GHz 借用該曲線，屬跨載波推估。區間外未知，SG 自身 PN 未建模；虛線是檢波前平均功率分量。",
            launch: { target: "sa", preset: "sa-pn" }, references: [saData, saManual]
          },
          {
            id: "sa-temperature", title: "03 · 訊號沒動，頻率讀值為何移動？", duration: "25–35 分鐘",
            question: "保持 SG 在 2 GHz，僅改 SA 溫度，Peak 的頻率還會完全相同嗎？",
            prerequisites: ["能使用 Single、Peak 與 Marker。", "分得清真實輸入頻率、顯示頻率和頻率基準。"],
            courseMapping: "Module 3 的實際系統考量延伸；不取代課程的 CST 或寬頻作業。",
            setup: "SG 2 GHz、−30 dBm、A；SA Span 20 kHz、RBW/VBW 100 Hz、2001 點、Positive Peak、標準參考、個體 42、25°C。PN 暫關，固定個體頻率偏差開啟。",
            steps: [
              "開啟 SG RF，按 Single → Peak，記錄 25°C 的 marker 頻率及模型摘要的頻率偏差。",
              "保持 SG 2 GHz 與個體 42，只把 SA 環境溫度改為 50°C，再 Single → Peak。",
              "比較兩次頻率、熱噪聲預算與條件提示；不要把噪聲起伏當作精確溫度係數。",
              "保持 50°C，將參考振盪器改為 OCXO-C08 選件，再 Single → Peak，對照較小的模型偏差範圍。",
              "保存 SA Session 或匯出 Trace CSV，記錄每次參考選項、溫度與真實 SG 頻率。",
              "關閉 SG RF，再 Single，最後 Stop；分清這次噪聲捕獲與之前保存的載波資料。"
            ],
            prediction: "先寫下溫度改變的是 SG 的設定，還是 SA 用來標定頻率的參考，再預測不同參考選項的差別。",
            observations: ["25°C 與 50°C 的顯示頻率差、虛擬個體 ID。", "標準參考與 OCXO-C08 的模型偏差範圍。", "50°C 時 DANL／相位噪聲的規格溫度條件提示。"],
            explain: "解釋為什麼固定 SG 頻率不代表 SA 的顯示值永遠不變，以及『較小規格上限』與『某次讀值恰好更準』的差別。",
            expected: "同一個體的頻率偏差可重現；溫度和參考選項會改變模型顯示頻率。25→50°C 的固定 noise factor 近似使平均熱噪聲預算增加約 0.35 dB，單點噪聲不必恰好增加此值。",
            limitations: "頻率偏差的線性溫漂形狀和個體分布是受官方上限約束的假設；熱噪聲 T 比例不是實測溫度曲線。50°C 超出 DANL/PN 的 20–30°C 條件。OCXO 是可選比較，未宣稱原配置已安裝；marker 還受顯示網格限制。",
            launch: { target: "sa", preset: "sa-temperature" }, references: [saData, saManual]
          }
        ]
      }
    ],
    future: [
      { title: "L-C 匹配網路與穩定性", reason: "接上 Coursera Module 2 的 3.6 GHz 設計，讓匹配前後的四個複數 S 參數、K 與 |Δ| 一起更新。", dependency: "需要可驗證的元件／二埠串接模型與 3–4.2 GHz 資料入口；課程 MA 數值不能當成 dB。目前不以 A/B 切換冒充匹配設計。" },
      { title: "Touchstone 匯入與資料核對", reason: "在同一實驗中比較理想 DUT、模擬量測與經核對的外部資料。", dependency: "需要匯入格式、參考阻抗、頻段與來源檢查；有矛盾的標頭或數值必須先釐清，不能當作已驗證資料。" },
      { title: "傳輸線、群延遲與 EM 結果", reason: "對應 Module 3，連接幾何、相位、群延遲及寬頻性能。", dependency: "需要傳輸線模型、相位取樣／展開與數值微分驗證；CST 作業仍需實際 2–6 GHz FR4 模型及求解紀錄。解析模型不能冒充 EM 結果。" },
      { title: "整合式期末實驗", reason: "用可重跑設定與自己的解釋完成一條從模型到報告的證據鏈。", dependency: "先取得並核對缺少的 amplifier_3to5GHz.s2p，完成上述匹配與寬頻分析；不能把只到 4.2 GHz 的 Module 2 資料當作期末資料。" },
      { title: "真實型號 Signal Generator", reason: "將 Generic CW source 擴充為依官方規格建模的獨立儀器學習路線。", dependency: "另選在售型號，核對 datasheet/manual、相位噪聲、功率誤差與操作控制，再建立來源、假設、可觀察實驗和測試。現在不替 Generic SG 貼上未實作的型號。" }
    ]
  };
  const english = {
    sparameters: {
      title: "Measure the four S-parameters",
      question: "How much signal travels forward, returns, and leaks backward?",
      setup: "Amplifier A, ideal receiver, 1–3 GHz, 201 points, −20 dBm, 1 kHz IFBW. M1 starts at 2 GHz.",
      steps: ["Press Single and wait for HOLD. Move M1 and watch all four traces follow the same frequency.", "At 2 GHz select S21 and S12 in Meas / Format. Compare forward and reverse transmission in dB.", "Switch S11 and S22 to Smith. Save your S2P and session in Save / Recall."],
      prediction: "For each source port, name the reflected and transmitted waves.",
      observations: ["Record S21 and S12 at 2 GHz. Identify the input and output reflection traces."],
      explain: "What do the first and second indices in S21 mean?",
      expected: "At 2 GHz the ideal DUT has S21 = 20 dB and S12 = −40 dB. To convert S11 or S22 to impedance, terminate the other port in 50 Ω.",
      limitations: "The standalone DUT uses a synthetic small-signal dataset over 1–3 GHz."
    },
    smith: {
      title: "Read impedance on a Smith chart",
      question: "Which part of the chart corresponds to a negative reactance?",
      setup: "Ideal amplifier A, 1–3 GHz, 201 points, −20 dBm, S11 Smith format.",
      steps: ["Press Single. Select Tr1 · S11 and Smith · R + jX under Meas / Format.", "Set M1 to 2 GHz. Read Zin, return loss and VSWR.", "Compare 1.5, 2 and 2.5 GHz. Switch to Tr4 · S22 to compare output matching."],
      prediction: "Where will Γ = 0.2 ∠−60° appear? What fraction of power returns?",
      observations: ["Record R, X, return loss and VSWR at the same frequency."],
      explain: "How do the position on the chart and the sign of X describe the input?",
      expected: "At 2 GHz, Zin ≈ 57.14 − j20.62 Ω, return loss ≈ 13.98 dB, VSWR = 1.50 and 4% of the incident power returns.",
      limitations: "The impedance describes the selected reference plane with the other port terminated in 50 Ω."
    },
    "gain-match": {
      title: "Compare gain and match",
      question: "Which amplifier would you choose for high gain and low reflection?",
      setup: "Ideal amplifiers A and B, 1–3 GHz, 201 points, −20 dBm. Compare both at 2 GHz.",
      steps: ["Capture A with Single. Record S21, S11 return loss and VSWR at 2 GHz.", "Use Save / Recall → Data → Memory. Select DUT B in Sweep Setup, then press Single.", "Compare B to the stored A trace at the same marker. Save the measurements."],
      prediction: "Which two measurements do you need to choose an amplifier?",
      observations: ["Compare A and B using gain and input return loss."],
      explain: "Which requirement leads you to choose A, and which leads you to choose B?",
      expected: "A gives 20 dB gain, 13.98 dB return loss and VSWR 1.50. B gives 26 dB gain, about 5.19 dB return loss and VSWR 3.44.",
      limitations: "These two synthetic amplifiers illustrate one trade-off. Stability and noise figure require additional data."
    },
    calibration: {
      title: "Calibrate both ports",
      question: "How much repeatable error can a two-port calibration remove?",
      setup: "Amplifier A, realistic receiver, 1–3 GHz, 1 kHz IFBW, −20 dBm, 23°C, 90 min warm-up.",
      steps: ["Press Single and save the uncorrected trace to Memory.", "Start a calibration in Cal. Measure Open, Short and Load on each port, then Thru (7/7).", "Apply calibration, reconnect the amplifier and sweep. Compare correction OFF and ON using fresh captures; finish with correction ON."],
      prediction: "Which known responses do the four standards provide?",
      observations: ["Record the uncalibrated trace and the corrected trace at 2 GHz."],
      explain: "Which errors survive calibration?",
      expected: "At the same temperature, corrected readings approach 20 dB gain and 57.14 − j20.62 Ω input impedance. Random noise remains.",
      limitations: "The teaching model uses ideal standards and eight coupled error coefficients. Physical connector repeatability and calibration-kit parasitics are outside its scope."
    },
    ifbw: {
      title: "Resolve a weak reverse signal",
      question: "Why does S12 fluctuate more than S21?",
      setup: "1.99–2.01 GHz, 201 points, S12 active, realistic receiver, −20 dBm, 70 kHz IFBW, averaging off.",
      steps: ["Capture S12 at 70 kHz IFBW and store it in Memory.", "Select Avg, set IF Bandwidth to 10 Hz, then press Single.", "Enable averaging, select factor 16 and Average Trigger. Sweep again and compare the variation and sweep time."],
      prediction: "How will a narrower IFBW change noise and sweep time?",
      observations: ["Record the noise budgets at both bandwidths and the effect of averaging."],
      explain: "Why does averaging reduce random noise while leaving a fixed bias?",
      expected: "The receiver budget drops from about −78.55 dBm at 70 kHz to −117.00 dBm at 10 Hz. The weak trace generally becomes smoother.",
      limitations: "The 1 Hz noise anchor comes from specifications. Bandwidth scaling of residual trace noise and sweep timing are teaching approximations."
    },
    temperature: {
      title: "Repeat a calibration at a new temperature",
      question: "What happens when a calibration made at 23°C is used at 33°C?",
      setup: "Amplifier A, 1–3 GHz, 10 Hz IFBW, realistic receiver, 23°C, virtual unit 42.",
      steps: ["Measure all seven standards, apply the calibration and reconnect the amplifier.", "Capture the 23°C trace in Memory. Change the instrument temperature to 33°C and sweep again.", "Repeat the full calibration at 33°C, reconnect and capture. Compare all three readings."],
      prediction: "Which errors can a new calibration at 33°C correct?",
      observations: ["Record the amplitude, phase and Smith point before heating, after heating, and after recalibration."],
      explain: "Why does a temperature-condition warning remain after recalibration?",
      expected: "The old calibration leaves a repeatable tracking error at 33°C. Recalibration reduces that residual while measurement noise remains.",
      limitations: "Typical instrument tracking coefficients constrain the model. The drift direction and linear response are teaching assumptions; the DUT and cable temperatures stay fixed."
    },
    "sa-level": {
      title: "Measure carrier power",
      question: "How does generator output become analyzer input power?",
      setup: "SG → amplifier A → RSA3030N. SG at 2 GHz and −30 dBm, RF off. Span 100 MHz, 100 kHz RBW, Positive Peak.",
      steps: ["Enable SG RF and press Single, then Peak. Record carrier frequency and level.", "Lower SG power to −40 dBm, capture again and compare peak levels.", "Raise analyzer attenuation and compare the noise floor. Switch SG RF off, take a final capture and stop."],
      prediction: "What level should follow a 20 dB amplifier driven at −30 dBm?",
      observations: ["Record both carrier levels and the floor with RF off."],
      explain: "What changes when you change SG power versus analyzer attenuation?",
      expected: "The ideal chain gives −10 dBm at the analyzer for −30 dBm drive and −20 dBm for −40 dBm drive. Receiver noise remains with RF off.",
      limitations: "This preset uses an ideal small-signal chain. Analyzer readings include its receiver model."
    },
    "sa-pn": {
      title: "Explore the phase-noise skirt",
      question: "Which part of the noise beside a tone follows its level?",
      setup: "2 GHz SG at −30 dBm, amplifier A. Analyzer span 2 MHz, 1 kHz RBW/VBW, RMS detector, 25°C.",
      steps: ["Enable SG RF and sweep. Compare traces with analyzer LO phase noise on and off.", "Enable phase noise again. Set the marker to 2.0001 GHz (100 kHz offset).", "Reduce SG power to −40 dBm, rescan and compare the skirt to the floor. Switch RF off, sweep and stop."],
      prediction: "What happens to the skirt when carrier power falls by 10 dB?",
      observations: ["Record the marker and receiver noise component for both carrier powers."],
      explain: "Why does dBc/Hz need carrier level and measurement bandwidth to predict a reading in dBm?",
      expected: "The modeled phase-noise contribution decreases with the carrier. The receiver floor remains with RF off.",
      limitations: "The official typical curve covers a 500 MHz carrier, 20–30°C and 1 kHz–1 MHz offsets. Applying it at 2 GHz is an extrapolation. SG phase noise is excluded."
    },
    "sa-temperature": {
      title: "Observe frequency-reference drift",
      question: "Can an unchanged 2 GHz source appear to move?",
      setup: "2 GHz, −30 dBm SG. Analyzer span 20 kHz, 100 Hz RBW/VBW, 2001 points, standard reference, virtual unit 42 at 25°C.",
      steps: ["Enable SG RF, press Single and Peak. Record the marker at 25°C.", "Change only the analyzer temperature to 50°C. Capture and compare at the same source frequency.", "Select OCXO-C08 at 50°C, capture and compare. Save the trace, switch RF off, sweep and stop."],
      prediction: "Which frequency reference determines the displayed value?",
      observations: ["Record the marker frequency and virtual unit for each reference and temperature."],
      explain: "How does a frequency-error limit differ from one unit's actual displayed error?",
      expected: "The same modeled unit has repeatable drift. With fixed noise factor, raising temperature from 25°C to 50°C increases the mean thermal budget by about 0.35 dB.",
      limitations: "Unit variation and linear drift are bounded teaching assumptions. 50°C lies outside the 20–30°C DANL and phase-noise conditions. Marker resolution also depends on the sweep grid."
    }
  };
  catalog.lessonText = function(lesson, lang) {
    if (lang !== 'en') return lesson;
    const isVna = lesson.launch.target === 'vna';
    const moduleById = {sparameters:1, smith:1, 'gain-match':2, calibration:3, ifbw:3, temperature:3};
    return {...lesson, ...english[lesson.id], duration: lesson.duration.replace('分鐘','min'),
      courseMapping: 'S-parameter Analysis · Module ' + (moduleById[lesson.id] || 3),
      prerequisites: isVna ? ['50 Ω reference', 'Complex S-parameters'] : ['Power in dBm', 'Frequency markers'],
      references:lesson.references.map(r=>({...r,label:r.url===courseUrl ? 'Coursera course outline' : r.label.includes('擴展')?'E5063A: expanding dynamic range':r.label}))};
  };
  if (typeof module === "object" && module.exports) module.exports = catalog;
  root.LabLearningCatalog = catalog;
})(typeof globalThis !== "undefined" ? globalThis : this);
