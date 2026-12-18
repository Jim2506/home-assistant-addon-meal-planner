// Planner tab: one week, meals per day, cart toggle per meal.
import { api } from '../api.js';
import { $, closeDialog, on, openDialog, registerView, render, state, toast } from '../core.js';
import { addDays, html, iso, monday, thumb } from '../format.js';
import { icon } from '../icons.js';

const dayName = (d) => d.toLocaleDateString('de-DE', { weekday: 'long' });
const dayDate = (d) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
const long = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
// "14.–20. Dezember", across months "29. Dez. – 4. Jan."
function range(a, b) {
  const same = a.getMonth() === b.getMonth();
  const left = same ? `${a.getDate()}.` : a.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const right = b.toLocaleDateString('de-DE', same ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
  return same ? `${left}–${right}` : `${left} – ${right}`;
}

const meal = (p) => html`
  <div class="card meal" data-act="showRecipe" data-id="${p.recipe_id}" data-servings="${p.servings}">
    ${thumb(p.thumbnail, p.title)}
    <div class="body">
      <b>${p.title}</b>
      <small>${p.servings} Portionen</small>
      <button class="chip cart ${p.list_id ? 'on' : ''}" aria-pressed="${p.list_id ? 'true' : 'false'}"
        title="${p.list_id ? 'Von der Einkaufsliste nehmen' : 'Auf die Einkaufsliste setzen'}"
        data-act="toggleCart" data-plan="${p.id}" data-list="${p.list_id ?? ''}">
        ${icon(p.list_id ? 'cartCheck' : 'cartPlus')}${p.list_id ? 'Auf der Liste' : 'Einkaufsliste'}</button>
    </div>
    <button class="icon-btn" data-act="deletePlan" data-id="${p.id}" data-recipe="${p.recipe_id}" data-day="${p.day}"
      data-servings="${p.servings}" data-listed="${p.list_id ? '1' : ''}" data-title="${p.title}"
      title="Aus dem Plan entfernen" aria-label="${p.title} aus dem Plan entfernen">${icon('close')}</button>
  </div>`;

registerView('plan', async () => {
  const entries = await api('plan?start=' + iso(state.week));
  const days = Array.from({ length: 7 }, (_, i) => addDays(state.week, i));
  const today = iso(new Date());
  const thisWeek = iso(monday(new Date())) === iso(state.week);
  return html`
    <h2>Planer</h2>
    <div class="wk">
      <button class="icon-btn" data-act="shiftWeek" data-days="-7" title="Vorige Woche" aria-label="Vorige Woche">${icon('prev')}</button>
      <div class="wk-label"><b>${range(days[0], days[6])}</b>${thisWeek
        ? html`<small>Diese Woche</small>`
        : html`<button class="link" data-act="thisWeek">Zu dieser Woche</button>`}</div>
      <button class="icon-btn" data-act="shiftWeek" data-days="7" title="Nächste Woche" aria-label="Nächste Woche">${icon('next')}</button>
    </div>
    ${days.map((d) => {
      const day = iso(d);
      const meals = entries.filter((p) => p.day === day);
      return html`
      <section class="day ${day === today ? 'today' : ''} ${meals.length ? '' : 'empty-day'}">
        <div class="day-hd">
          <h4>${dayName(d)} <span>${dayDate(d)}</span>${day === today ? html` <em>Heute</em>` : ''}</h4>
          <button class="icon-btn" data-act="planDialog" data-day="${day}" title="Rezept planen" aria-label="Rezept planen am ${long(d)}">${icon('plus')}</button>
        </div>
        ${meals.map(meal)}
      </section>`;
    })}
    ${entries.length ? html`<button class="btn block" data-act="weekToList">${icon('cartPlus')}Woche auf die Einkaufsliste</button>`
      : html`<p class="empty">Für diese Woche ist noch nichts geplant. Mit + an einem Tag ein Rezept einplanen.</p>`}`;
});

on('shiftWeek', (el) => {
  state.week = addDays(state.week, +el.dataset.days);
  return render();
});
on('thisWeek', () => {
  state.week = monday(new Date());
  return render();
});

on('planDialog', async (el) => {
  const recipes = await api('recipes');
  if (!recipes.length) return toast('Erst ein Rezept hinzufügen, dann kann es eingeplant werden.');
  openDialog(html`
    <h3>Rezept planen</h3>
    <p class="mut">${long(new Date(el.dataset.day + 'T12:00'))}</p>
    <label>Rezept<select id="r" data-change="planRecipeChanged">${recipes.map((r) => html`<option value="${r.id}" data-servings="${r.servings}">${r.title}</option>`)}</select></label>
    <label>Portionen<input id="s" type="number" min="1" value="${recipes[0].servings}"></label>
    <div class="actions">
      <button class="btn secondary" data-act="closeDialog">Abbrechen</button>
      <button class="btn" data-act="savePlan" data-day="${el.dataset.day}">Speichern</button>
    </div>`);
});
on('planRecipeChanged', (el) => { $('#s').value = el.selectedOptions[0].dataset.servings; });
on('savePlan', async (el) => {
  await api('plan', 'POST', { day: el.dataset.day, recipe_id: +$('#r').value, servings: +$('#s').value });
  closeDialog();
  return render();
});
// Removed at once; "Rückgängig" plans it again (and puts it back on the list if it was there).
on('deletePlan', async (el) => {
  const { id, recipe, day, servings, listed, title } = el.dataset;
  await api('plan/' + id, 'DELETE');
  await render();
  toast(`„${title}“ entfernt`, {
    action: 'Rückgängig',
    run: async () => {
      const p = await api('plan', 'POST', { day, recipe_id: +recipe, servings: +servings });
      if (listed) await api('shopping/recipes', 'POST', { plan_id: p.id });
      return render();
    },
  });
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
