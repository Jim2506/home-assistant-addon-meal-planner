// App state, rendering, dialogs and the action dispatcher shared by all views.
import { html, monday } from './format.js';
import { icon } from './icons.js';

export const $ = (s) => document.querySelector(s);

// UI state. coll: null = collections overview, '*' = all recipes, else a collection name.
export const state = {
  tab: 'rec', // start on the collections
  week: monday(new Date()),
  coll: null,
  search: '',
  recipesOpen: false, // "Für N Rezepte" on the shopping list expanded
};

// --- Views ----------------------------------------------------------------------------
// navTab: the nav button to highlight, for pages opened from a tab (ingredients → Sammlungen).
const views = {};
export const registerView = (tab, fn, navTab = tab) => { views[tab] = { fn, navTab }; };
export const setApp = (markup) => { $('#app').innerHTML = String(markup); };

const OFFLINE_NOTICE = () => html`<h2>Keine Verbindung</h2><div class="off">${icon('offline')}<span>Home Assistant ist gerade nicht erreichbar. Die Einkaufsliste funktioniert offline weiter.</span></div>`;

// Renders can overlap (tab tapped while the previous one still loads); only the latest one is shown.
let renderSeq = 0;

export async function render() {
  const seq = ++renderSeq;
  const view = views[state.tab];
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === view.navTab));
  let markup;
  try {
    markup = await view.fn();
  } catch (e) {
    if (!e.offline) throw e;
    markup = OFFLINE_NOTICE();
  }
  if (seq === renderSeq) setApp(markup);
}

// --- Dialog ---------------------------------------------------------------------------
export function openDialog(markup) {
  const d = $('#dlg');
  d.innerHTML = String(markup);
  if (!d.open) d.showModal();
}
export const closeDialog = () => $('#dlg').close();

// --- Actions --------------------------------------------------------------------------
// Markup declares behaviour with data attributes instead of inline handlers (ES modules
// have no globals): data-act (click), data-change, data-input, data-enter (Enter key),
// data-toggle (<details>). The handler gets the element (arguments in el.dataset) and the event.
// The innermost element with the attribute wins, so a button inside a clickable card
// doesn't also trigger the card.
const actions = {};
export const on = (name, fn) => {
  if (actions[name]) throw new Error(`action ${name} registered twice`);
  actions[name] = fn;
};

const report = (e) => {
  console.error(e);
  alert(e.message);
};

function dispatch(attr) {
  return (event) => {
    if (attr === 'enter' && event.key !== 'Enter') return;
    const el = event.target.closest?.(`[data-${attr}]`);
    if (!el) return;
    const fn = actions[el.dataset[attr]];
    if (!fn) return report(new Error(`unknown action ${el.dataset[attr]}`));
    Promise.resolve()
      .then(() => fn(el, event))
      .catch(report);
  };
}

export function installActions() {
  document.addEventListener('click', dispatch('act'));
  document.addEventListener('change', dispatch('change'));
  document.addEventListener('input', dispatch('input'));
  document.addEventListener('keydown', dispatch('enter'));
  document.addEventListener('toggle', dispatch('toggle'), true); // toggle doesn't bubble
  window.addEventListener('unhandledrejection', (e) => report(e.reason));
}

on('tab', (el) => {
  state.tab = el.dataset.tab;
  return render();
});
on('closeDialog', closeDialog);
