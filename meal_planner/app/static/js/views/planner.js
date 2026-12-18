// Planner tab: one week, meals per day, cart toggle per meal.
import { api } from '../api.js';
import { $, closeDialog, on, openDialog, registerView, render, state } from '../core.js';
import { addDays, html, iso, thumb } from '../format.js';

const short = (d) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
const long = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

registerView('plan', async () => {
  const entries = await api('plan?start=' + iso(state.week));
  const days = Array.from({ length: 7 }, (_, i) => addDays(state.week, i));
  const meal = (p) => html`
    <div class="card" data-act="showRecipe" data-id="${p.recipe_id}" data-servings="${p.servings}">
      ${thumb(p.thumbnail)}<b>${p.title}<small>${p.servings} Portionen</small></b>
      <button class="g cart ${p.list_id ? 'on' : ''}" title="${p.list_id ? 'Von der Einkaufsliste nehmen' : 'Auf die Einkaufsliste'}"
        data-act="toggleCart" data-plan="${p.id}" data-list="${p.list_id ?? ''}">🛒</button>
      <button class="g" data-act="deletePlan" data-id="${p.id}">✕</button>
    </div>`;
  return html`
    <h2>Planer</h2>
    <div class="wk"><button class="g" data-act="shiftWeek" data-days="-7">‹</button><b>${short(days[0])} – ${short(days[6])}</b><button class="g" data-act="shiftWeek" data-days="7">›</button></div>
    ${days.map((d) => html`<h4>${long(d)}</h4>${entries.filter((p) => p.day === iso(d)).map(meal)}<button class="add" data-act="planDialog" data-day="${iso(d)}">+</button>`)}
    <button class="add primary" data-act="weekToList">Woche auf die Einkaufsliste</button>`;
});

on('shiftWeek', (el) => {
  state.week = addDays(state.week, +el.dataset.days);
  return render();
});

on('planDialog', async (el) => {
  const recipes = await api('recipes');
  if (!recipes.length) return alert('Erst ein Rezept importieren.');
  openDialog(html`
    <h3>Rezept planen</h3>
    <select id="r" data-change="planRecipeChanged">${recipes.map((r) => html`<option value="${r.id}" data-servings="${r.servings}">${r.title}</option>`)}</select>
    <input id="s" type="number" min="1" value="${recipes[0].servings}">
    <button data-act="savePlan" data-day="${el.dataset.day}">Speichern</button> <button class="g" data-act="closeDialog">Abbrechen</button>`);
});
on('planRecipeChanged', (el) => { $('#s').value = el.selectedOptions[0].dataset.servings; });
on('savePlan', async (el) => {
  await api('plan', 'POST', { day: el.dataset.day, recipe_id: +$('#r').value, servings: +$('#s').value });
  closeDialog();
  return render();
});
on('deletePlan', async (el) => {
  await api('plan/' + el.dataset.id, 'DELETE');
  return render();
});

// Toggle one planned meal on/off the shopping list.
on('toggleCart', async (el) => {
  const listId = el.dataset.list;
  await (listId ? api('shopping/recipes/' + listId, 'DELETE') : api('shopping/recipes', 'POST', { plan_id: +el.dataset.plan }));
  return render();
});

// Put the displayed week on the list; in the current week only from today on.
on('weekToList', async () => {
  const start = iso(state.week);
  const end = iso(addDays(state.week, 7));
  const today = iso(new Date());
  await api('shopping/recipes/range', 'POST', { start: today > start && today < end ? today : start, end });
  state.tab = 'shop';
  return render();
});
