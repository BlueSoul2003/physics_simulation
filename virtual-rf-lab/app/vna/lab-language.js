import { panelText } from './lab-language-static.js?v=20261120';
import { instrumentMessages } from './lab-language-messages.js';
import { chineseWarnings } from './lab-language-warnings.js';

const english = new Map(Object.entries({ ...panelText, ...instrumentMessages }));
const containsHan = /[\u3400-\u9fff]/u;
const quoted = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Receiver notices interleave localized phrases with live readings and instrument IDs.
const phrases = new RegExp([...english.keys()].sort((a, b) => b.length - a.length).map(quoted).join('|'), 'gu');
const warningPhrases = new RegExp(Object.keys(chineseWarnings).sort((a, b) => b.length - a.length).map(quoted).join('|'), 'g');
const excluded = '[data-course-ui], #learn-root, #learn-dock, .rf-course-catalog, script, style, [contenteditable="true"]';
const literalContent = 'textarea, pre, code';
const attributes = ['aria-label', 'aria-description', 'title', 'placeholder', 'alt'];
const originals = new WeakMap();
const svgShapes = new Set(['line', 'path', 'polyline', 'polygon', 'rect', 'circle']);
let language = 'zh';
let observer;

export function translateLabText(source, lang = language) {
  if (typeof source !== 'string') return source;
  if (lang === 'zh') {
    if (!/[a-z]{2}/i.test(source)) return source;
    return source.replace(warningPhrases, phrase => chineseWarnings[phrase])
      .replace(/AMPLIFIER MODEL_LIMIT: (\S+) (input|total incident input) ([−\d.-]+) dBm exceeds ([−\d.-]+) dBm; no damage prediction\./g,
        (_, id, kind, actual, limit) => `放大器 MODEL_LIMIT：${id} ${kind === 'input' ? '输入' : '总入射输入'} ${actual} dBm 超过 ${limit} dBm 教学上限。`);
  }
  if (lang !== 'en' || !containsHan.test(source)) return source;
  const exact = english.get(source);
  if (exact !== undefined) return exact;
  return source.replace(phrases, phrase => english.get(phrase));
}

function localizeValue(node, field, current, write) {
  let entries = originals.get(node);
  const prior = entries?.get(field);
  if (!current && !prior) return;
  const source = prior && prior.display === current ? prior.source : current;
  const display = translateLabText(source);
  if (display === source) entries?.delete(field);
  else {
    if (!entries) originals.set(node, entries = new Map());
    entries.set(field, { source, display });
  }
  if (display !== current) write(display);
}

function localizeText(node) {
  localizeValue(node, 'text', node.data, value => { node.data = value; });
}

function localizeAttribute(element, name) {
  localizeValue(element, name, element.getAttribute(name), value => element.setAttribute(name, value));
}

function localizeTree(node) {
  if (node.nodeType === 3) {
    if (!node.parentElement?.closest(excluded + ', ' + literalContent)) localizeText(node);
    return;
  }
  if (node.nodeType !== 1 || svgShapes.has(node.localName) || node.closest(excluded)) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(child) {
      if (child.nodeType === 3 && child.parentElement?.closest(literalContent)) return NodeFilter.FILTER_REJECT;
      return child.nodeType === 1 && (svgShapes.has(child.localName) || child.matches(excluded))
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
  });
  for (let child = node; child; child = walker.nextNode()) {
    if (child.nodeType === 3) localizeText(child);
    else for (const name of attributes) if (child.hasAttribute(name)) localizeAttribute(child, name);
  }
}

function localizeUpdates(changes) {
  const addedRoots = new Set();
  for (const change of changes) {
    const node = change.target;
    if (!node.isConnected) continue;
    if (change.type === 'attributes') {
      if (!node.closest(excluded)) localizeAttribute(node, change.attributeName);
    } else if (change.type === 'characterData') {
      addedRoots.add(node);
    } else {
      for (const added of change.addedNodes) {
        if (added.isConnected && !svgShapes.has(added.localName)) addedRoots.add(added);
      }
    }
  }
  // A redraw can append a panel, its rows and their labels in the same task.
  // Visit the finished panel once, regardless of the insertion order.
  for (const node of addedRoots) {
    let parent = node.parentNode;
    while (parent && !addedRoots.has(parent)) parent = parent.parentNode;
    if (!parent) localizeTree(node);
  }
}

export function setLabLanguage(lang) {
  language = lang === 'en' ? 'en' : 'zh';
  observer?.disconnect();
  localizeTree(document.body);
  observer ??= new MutationObserver(localizeUpdates);
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes
  });
}
