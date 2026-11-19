// Drawers are presentation state; circuit and captures remain owned by bench.js.
export function initBenchShell() {
  const root = document.getElementById('view-bench');
  const panels = new Map(['tools', 'data'].map(name => [name, {
    panel: document.getElementById('bench-drawer-' + name),
    trigger: document.getElementById('bench-edge-' + name),
  }]));
  let openPanel = null;
  let gesture = null;
  function show(name, focus = true, targetId = null) {
    if (name !== null && !panels.has(name)) return;
    clearDrag();
    const previous = openPanel;
    openPanel = name;
    root.dataset.drawer = name ?? '';
    for (const [key, {panel, trigger}] of panels) {
      const open = key === name;
      panel.inert = !open;
      panel.setAttribute('aria-hidden', String(!open));
      trigger.setAttribute('aria-expanded', String(open));
    }
    window.dispatchEvent(new CustomEvent('lab:drawer', {detail: name}));
    if (focus) {
      if (name) requestAnimationFrame(() => {
        if (openPanel !== name || root.hidden) return;
        const target = targetId ? document.getElementById(targetId) : panels.get(name).panel.querySelector('h2');
        if (targetId) target.scrollIntoView({block: 'center'});
        target.focus({preventScroll: true});
      });
      else if (previous) panels.get(previous).trigger.focus({preventScroll: true});
    }
  }
  function clearDrag() {
    if (gesture?.frame) cancelAnimationFrame(gesture.frame);
    for (const {panel} of panels.values()) {
      delete panel.dataset.dragging;
      panel.style.removeProperty('transform');
      panel.style.removeProperty('opacity');
    }
    gesture = null;
    root.dataset.drawer = openPanel ?? '';
  }
  for (const [name, {panel, trigger}] of panels) {
    let ignoreClick = false;
    trigger.addEventListener('click', event => {
      if (ignoreClick && event.detail !== 0) { ignoreClick = false; return; }
      ignoreClick = false;
      show(openPanel === name ? null : name);
    });
    const paintDrag = () => {
      const g = gesture;
      if (!g || !g.active) return;
      g.frame = 0;
      panel.style.transform = `translateX(${(name === 'tools' ? 1 : -1) * g.width * (1 - g.progress)}px)`;
      panel.style.opacity = String(.5 + g.progress * .5);
    };
    const updateDrag = event => {
      const g = gesture;
      if (!g || g.id !== event.pointerId || g.rejected) return;
      const dx = event.clientX - g.x, dy = event.clientY - g.y;
      if (!g.active) {
        if (Math.hypot(dx, dy) < 8) return;
        if (Math.abs(dx) <= Math.abs(dy) * 1.6) { g.rejected = true; return; }
        g.active = true;
        panel.dataset.dragging = 'true';
        root.dataset.drawer = name;
      }
      event.preventDefault();
      g.progress = Math.max(0, Math.min(1, g.start + dx * (name === 'tools' ? -1 : 1) / g.width));
      if (!g.frame) g.frame = requestAnimationFrame(paintDrag);
    };
    for (const handle of [trigger, panel.querySelector('[data-drawer-grip]')]) {
      handle.addEventListener('pointerdown', event => {
        if (handle !== trigger && event.target?.closest('button,a,input,select')) return;
        if (!event.isPrimary || event.button !== 0) { clearDrag(); return; }
        clearDrag();ignoreClick = false;
        gesture = {id: event.pointerId, x: event.clientX, y: event.clientY,
          origin: openPanel, start: openPanel === name ? 1 : 0, progress: openPanel === name ? 1 : 0,
          width: panel.getBoundingClientRect().width || 440, active: false, rejected: false, frame: 0};
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener('pointermove', updateDrag);
      handle.addEventListener('pointerup', event => {
        updateDrag(event);
        const g = gesture;
        if (!g || g.id !== event.pointerId) return;
        ignoreClick = g.active || g.rejected || Math.hypot(event.clientX - g.x, event.clientY - g.y) > 10;
        const target = g.active ? (g.start ? (g.progress <= .75 ? null : name) : (g.progress >= .25 ? name : g.origin)) : g.origin;
        clearDrag();
        if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
        if (ignoreClick) show(target);
      });
      handle.addEventListener('pointercancel', () => {
        const origin = gesture?.origin ?? openPanel;
        clearDrag();ignoreClick = true;show(origin, false);
      });
      handle.addEventListener('lostpointercapture', event => {
        if(gesture?.id!==event.pointerId)return;
        const origin=gesture.origin;clearDrag();ignoreClick=true;show(origin,false);
      });
    }
    panel.querySelector('[data-close-drawer]').addEventListener('click', () => show(null));
  }
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (openPanel || gesture)) { event.preventDefault(); show(null); }
  });
  window.addEventListener('lab:view', event => {
    document.body.classList.toggle('bench-immersive', event.detail === 'bench');
    show(null, false);
  });
  for (const button of root.querySelectorAll('[data-workspace]')) {
    button.addEventListener('click', () => {
      const tab = document.getElementById('tab-' + button.dataset.workspace);
      tab.click();
      tab.focus();
    });
  }
  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    if (root.hidden) document.getElementById('tab-bench').click();
    show('tools', true, 'bench-selected');
  });
  show(null, false);
  return {show};
}
