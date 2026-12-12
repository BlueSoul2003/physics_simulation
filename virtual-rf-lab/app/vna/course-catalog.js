const benchTopics = {
  vna: [
    ['amplifier', '接线量放大器增益', 'Wire an amplifier and measure gain'],
    ['bench-preset-vna', '查看四个 S 参数', 'Inspect all four S-parameters'],
    ['bench-compression-vna', '找到增益压缩点', 'Find gain compression'],
    ['bench-preset-protection', '过载后恢复测量', 'Recover from overload'],
  ],
  sa: [
    ['bench-preset-sa', '找到信号源的载波', 'Find the source carrier'],
    ['bench-compression-sa', '观察基波压缩', 'Measure fundamental compression'],
    ['bench-harmonics', '找出单音谐波', 'Identify single-tone harmonics'],
    ['bench-imd', '分辨双音互调', 'Resolve two-tone products'],
  ],
  bench: [['bench-preset-reflection', '换终端，观察反射功率', 'Change the load and measure reflections']],
};

const notebooks = [
  ['00_Getting_Started','开始使用','Getting started'],
  ['basics/01_Python_Basics_for_Virtual_RF_Lab','Python 入门','Python basics'],
  ['basics/02_SCPI_and_VISA_Basics','SCPI 与 VISA','SCPI and VISA'],
  ['vna/01_VNA_Amplifier','VNA 放大器测量','VNA amplifier measurements'],
  ['rf/01_First_Tone_Experiment','第一次单音测量','First tone measurement'],
  ['rf/02_RSA3030N_Spectrum_Analyzer','RSA3030N 频谱测量','RSA3030N spectrum measurements'],
  ['mso/01_First_CH1_Acquisition','第一次 CH1 采集','First CH1 capture'],
  ['mso/02_Run_Measure_Save','采集、测量和保存','Run, measure and save'],
  ['mso/03_Generic_SCPI_Control','使用 SCPI 控制示波器','Control the MSO with SCPI'],
];

function node(parent, tag, text='', className='') {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

export function mountCatalog({host, lang, onLesson, onPreset, onGuide, onFree, onClose, onLanguage}) {
  const t = (zh, en) => lang === 'en' ? en : zh;
  const activeGroup = host.querySelector('details[data-group][open]')?.dataset.group || 'vna';
  const scrollTop = host.querySelector('.rf-course-list')?.scrollTop || 0;
  const restoreLangFocus = host.contains(document.activeElement) && document.activeElement.hasAttribute('data-course-language');
  const roadmapOpen = host.querySelector('.rf-course-roadmap')?.open;
  host.replaceChildren();
  const catalog = node(host, 'div', '', 'rf-course-catalog');
  const head = node(catalog, 'div', '', 'rf-course-heading');
  node(head, 'h2', t('实验目录','Experiments'));
  if(onLanguage) {
    const language = node(head,'button',t('English','中文'),'rf-course-language');
    language.type='button';
    language.dataset.courseLanguage='';
    language.setAttribute('aria-label',t('Switch to English','切换到中文'));
    language.onclick=onLanguage;
    if(restoreLangFocus)language.focus({preventScroll:true});
  }
  const close = node(head, 'button', '×');
  close.type = 'button';
  close.setAttribute('aria-label', t('关闭目录','Close catalog'));
  close.onclick = onClose;
  const list = node(catalog, 'div', '', 'rf-course-list');
  function group(id, title) {
    const details = node(list, 'details');
    details.dataset.group = id;
    details.open = id === activeGroup;
    const summary = node(details, 'summary', title);
    summary.addEventListener('click', () => {
      if (!details.open) for (const other of list.querySelectorAll('details[data-group][open]')) other.open = false;
    });
    return details;
  }
  function action(parent, label, callback, id) {
    const button = node(parent, 'button', label, 'rf-course-item');
    button.type = 'button';
    button.onclick = () => callback(id);
  }
  function anchor(parent, label, href, download = false) {
    const a = node(parent, 'a',label,'rf-course-item');
    a.href = href;
    if (download) a.download = '';
    else { a.target = '_blank'; a.rel = 'noopener'; }
  }
  function presets(parent, key) {
    for (const [id,zh,en] of benchTopics[key]) action(parent,t(zh,en),id==='amplifier'?onLesson:onPreset,id);
  }
  anchor(list, t('RF Studio · 10 个互动实验与校正练习','RF Studio · 10 interactive labs and calibration'), './studio/');
  const models = window.LabLearningCatalog.models;
  for (const model of models) {
    const kind = model.id === 'e5063a-265' ? 'vna' : 'sa';
    const section = group(kind, model.title + (kind === 'vna' ? ' · 265' : ' · PA'));
    node(section,'h3',t('工作台接线','Bench circuits'));
    presets(section,kind);
    if(kind==='vna') action(section,t('在工作台读 Smith 图','Read a Smith chart on the bench'),onLesson,'smith');
    node(section,'h3',t('仪器练习','Instrument studies'));
    for (const lesson of model.lessons) {
      const view = window.LabLearningCatalog.lessonText(lesson,lang);
      action(section,view.title.replace(/^\d+\s*·\s*/,''),onGuide,lesson.id);
    }
  }
  const bench = group('bench',t('器材与自由工作台','Components and free bench'));
  action(bench,t('打开我的工作台','Open my bench'),onFree);
  presets(bench,'bench');
  const more = group('reference',t('参考与进阶','Reference and further practice'));
  node(more,'h3',t('仪器资料','Instrument references'));
  for (const model of models) {
    const refs = model.lessons.flatMap(l=>l.references);
    for (const ref of new Map(refs.filter(r=>/datasheet|manual|user guide/i.test(r.label)).map(r=>[r.url,r])).values()) {
      anchor(more,ref.label,ref.url);
    }
  }
  anchor(more,t('教学模型与适用范围','Teaching models and limits'),'../../docs/MODEL_LIMITS.md');
  anchor(more,'Coursera · S-parameter Analysis',window.LabLearningCatalog.course.url);
  const roadmap = node(more,'details','','rf-course-roadmap');
  roadmap.open = Boolean(roadmapOpen);
  node(roadmap,'summary',t('后续模型','Planned models'));
  const futureEn = [
    'L–C matching and stability need a validated network model and data for the target band.',
    'Touchstone import needs format, frequency range and reference-impedance checks.',
    'Group delay needs phase unwrapping and verified differentiation. EM comparisons need solver data.',
    'The capstone needs a verified 3–5 GHz amplifier dataset.',
    'A model-specific signal generator needs verified datasheet limits and operating controls.',
  ];
  window.LabLearningCatalog.future.forEach((item,i)=>node(roadmap,'p',t(item.title+' · '+item.dependency,futureEn[i])));
  node(more,'h3',t('记录与导出','Records and exports'));
  node(more,'p',t('在仪器练习中记录 Marker 并导出 Markdown。VNA 的 Save / Recall 保存 Session 和 S2P，SA 的保存和导出区域可下载 Trace CSV。','Record a marker in an instrument study and export the worksheet. Save a VNA session or S2P under Save / Recall, or use the SA export controls to download a trace CSV.'));
  node(more,'h3','Generic MSO');
  if (/^\/vna\/(?:index\.html)?$/.test(location.pathname)) anchor(more,t('打开示波器','Open oscilloscope'),'../');
  else {
    node(more,'p',t('在本地实验室目录运行以下命令，然后打开本机的 8765 端口。','Run this in the lab directory, then open localhost on port 8765.'));
    node(more,'code','python app/server.py');
  }
  node(more,'h3','Python · Jupyter');
  for (const [path,zh,en] of notebooks) anchor(more,t(zh,en),`../../tutorials/${path}.ipynb`,true);
  const feedback = node(list,'section','','rf-feedback');
  const issue = new URL('https://github.com/BlueSoul2003/physics_simulation/issues/new');
  issue.searchParams.set('title','[Virtual RF Lab] ');
  issue.searchParams.set('body',t('实验或仪器：\n我尝试了：\n我的发现或建议：','Experiment or instrument:\nWhat I tried:\nWhat happened or could improve:'));
  anchor(feedback,t('反馈 · GitHub Issues ↗','Feedback · GitHub Issues ↗'),issue.href);
  node(feedback,'small',t('反馈公开可见，需要 GitHub 账号。请只分享实验现象。','Public feedback requires a GitHub account. Share only your experiment observations.'));
  list.scrollTop = scrollTop;
}
