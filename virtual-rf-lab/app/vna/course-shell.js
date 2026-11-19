import {mountLesson} from './course-lesson.js?v=20261120';
import {mountCatalog} from './course-catalog.js';
import {setLabLanguage} from './lab-language.js?v=20261120';

const get = id => document.getElementById(id);
const lessons = new Set(['amplifier', 'smith']);
const views = new Set(['bench','vna','sa','learn']);

export function initCourseShell(bridge) {
  const dialog = get('course-dialog');
  const host = get('course-lesson');
  const presets = new Set(Array.from(get('bench-experiment').options, option => option.value));
  const guideIds = new Set(window.LabLearningCatalog.models.flatMap(model => model.lessons.map(lesson => lesson.id)));
  let lessonUI, context, view, lang;
  try { lang = localStorage.getItem('rf-lab.language'); } catch {}
  if (!['en','zh'].includes(lang)) lang = navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';

  function address(where, panel='bench') {
    if(where==='free')return panel;
    const defaultView=where.startsWith('guide/')?'learn':'bench';
    return where+(panel===defaultView?'':'/'+panel);
  }
  function decode(hash) {
    if (!hash) return ['lesson/amplifier','bench'];
    const [type,id,panel] = hash.split('/');
    if ((type === 'lesson' && lessons.has(id)) || (type === 'experiment' && presets.has(id)) || (type === 'guide' && guideIds.has(id))) {
      return [type + '/' + id, views.has(panel) ? panel : type === 'guide' ? 'learn' : 'bench'];
    }
    return ['free',views.has(type) ? type : 'bench'];
  }
  function navigate(where, panel='bench') {
    const hash=address(where,panel);
    if (location.hash.slice(1)!==hash) history.pushState(null,'','#'+hash);
    apply(where,panel);
  }
  function apply(where, panel) {
    const changed=context!==where;
    if (changed) {
      lessonUI?.destroy();
      lessonUI=null;
      if(context?.startsWith('guide/')) window.LabLearn?.leaveGuide();
      context=where;
      const [kind,id]=where.split('/');
      const bank=kind==='lesson'?'course.amplifier':where;
      bridge.activate(bank,kind==='experiment'?id:null);
      if (kind==='guide') window.LabLearn?.selectLesson(id);
      if (kind==='lesson') {
        lessonUI=mountLesson(host,{...bridge.lesson,lang,lesson:id,goLesson:next=>navigate('lesson/'+next)});
      }
      host.hidden=!lessonUI;
      get('view-bench').classList.toggle('course-active',!!lessonUI);
    }
    view=panel;
    bridge.view(panel);
    if (changed && where.startsWith('experiment/') && panel==='bench') bridge.openExperiment(where.split('/')[1]);
    lessonUI?.update();
  }
  function catalog() {
    mountCatalog({host:get('course-directory'),lang,
      onLanguage:toggleLanguage,onClose:()=>dialog.close(),onFree:()=>pick('free'),
      onGuide:id=>pick('guide/'+id,'learn'),
      onLesson:id=>pick('lesson/'+id),onPreset:id=>pick('experiment/'+id)});
  }
  function pick(where,panel) { dialog.close();navigate(where,panel); }
  function paintLanguage() {
    document.documentElement.lang=lang==='en'?'en':'zh';
    for (const id of ['course-language','panel-language']) {
      get(id).textContent=lang==='en'?'中文':'English';
      get(id).setAttribute('aria-label',lang==='en'?'切换到中文':'Switch to English');
    }
    get('panel-browse').textContent=get('course-browse').textContent=lang==='en'?'Experiments':'实验目录';
    dialog.setAttribute('aria-label',get('course-browse').textContent);
    window.LabLearn?.setLanguage(lang);
    setLabLanguage(lang);
    lessonUI?.setLanguage(lang);
    if(dialog.open) catalog();
  }
  function toggleLanguage(){
    lang=lang==='en'?'zh':'en';
    try { localStorage.setItem('rf-lab.language',lang); } catch {}
    paintLanguage();
  }
  get('course-language').onclick=get('panel-language').onclick=toggleLanguage;
  get('panel-browse').onclick=get('course-browse').onclick=()=>{
    catalog();dialog.showModal();
  };
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  window.addEventListener('hashchange',()=>apply(...decode(location.hash.slice(1))));
  window.addEventListener('lab:guide',event=>{if(guideIds.has(event.detail))navigate('guide/'+event.detail,'learn');});
  paintLanguage();
  return {
    start(){const route=decode(location.hash.slice(1));if(!location.hash)history.replaceState(null,'','#'+address(...route));apply(...route);},
    panel(panel){navigate(context??'free',panel);},
    activeLesson(){return context?.startsWith('lesson/');},
    update(){if(view==='bench')lessonUI?.update();},
    preset(id){navigate('experiment/'+id);},
  };
}
