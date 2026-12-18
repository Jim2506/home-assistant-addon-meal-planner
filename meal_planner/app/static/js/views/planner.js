// Planner tab: one week, meals per day, cart toggle per meal.
import { api } from '../api.js';
import { $, closeDialog, on, openDialog, registerView, render, state, toast } from '../core.js';
import { addDays, dayShort, html, iso, monday, thumb } from '../format.js';
import { icon } from '../icons.js';
import { checkDialog } from './check.js';
import { cookedText, ratingStars } from './collections.js';
import { planForm } from './recipe.js';

const dayName = (d) => d.toLocaleDateString('de-DE', { weekday: 'long' });
const dayDate = (d) => d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
const long = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const fromIso = (day) => new Date(day + 'T12:00');
// "14.–20. Dezember", across months "29. Dez. – 4. Jan."
function range(a, b) {
  const same = a.getMonth() === b.getMonth();
  const left = same ? `${a.getDate()}.` : a.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const right = b.toLocaleDateString('de-DE', same ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
  return same ? `${left}–${right}` : `${left} – ${right}`;
}

let entries = []; // plan entries of the shown week

const cartChip = (p) => html`
  <button class="chip cart ${p.list_id ? 'on' : ''}" aria-pressed="${p.list_id ? 'true' : 'false'}"
    title="${p.list_id ? 'Von der Einkaufsliste nehmen' : 'Auf die Einkaufsliste setzen'}"
    data-act="toggleCart" data-plan="${p.id}" data-list="${p.list_id ?? ''}">
    ${icon(p.list_id ? 'cartCheck' : 'cartPlus')}${p.list_id ? 'Auf der Liste' : 'Einkaufsliste'}</button>`;

// Leftover entries (meal prep, decision 0028) aren't shopped for: their cook day is.
const meal = (p) => html`
  <div class="card meal" data-act="showRecipe" data-id="${p.recipe_id}" data-servings="${p.servings}">
    ${thumb(p.thumbnail, p.title)}
    <div class="body">
      <b>${p.title}</b>
      <small>${p.servings} Portionen${entries.some((e) => e.leftover_of === p.id) ? ' · Meal Prep' : ''}</small>
      ${p.leftover_of ? html`<span class="chip leftover">${icon('leftovers')}Reste vom ${dayShort(p.leftover_day)}</span>` : cartChip(p)}
    </div>
    <button class="icon-btn" data-act="mealMenu" data-id="${p.id}"
      title="Ändern oder entfernen" aria-label="${p.title} ändern oder entfernen">${icon('more')}</button>
  </div>`;

registerView('plan', async () => {
  // The week before is loaded too: an empty week can take it over.
  const both = await api(`plan?start=${iso(addDays(state.week, -7))}&days=14`);
  const start = iso(state.week);
  entries = both.filter((p) => p.day >= start);
  const before = both.length - entries.length;
  const days = Array.from({ length: 7 }, (_, i) => addDays(state.week, i));
  const today = iso(new Date());
  const thisWeek = iso(monday(new Date())) === start;
  return html`
    <h2>Planer</h2>
    <div class="wk">
      <button class="icon-btn" data-act="shiftWeek" data-days="-7" title="Vorige Woche" aria-label="Vorige Woche">${icon('prev')}</button>
      <div class="wk-label"><b>${range(days[0], days[6])}</b>${thisWeek
        ? html`<small>Diese Woche</small>`
        : html`<button class="link" data-act="thisWeek">Zu dieser Woche</button>`}</div>
      <button class="icon-btn" data-act="shiftWeek" data-days="7" title="Nächste Woche" aria-label="Nächste Woche">${icon('next')}</button>
    </div>
    <div class="sortbar">
      <button class="chip" data-act="suggestMeals">${icon('idea')}Was kochen wir?</button>
      ${!entries.length && before ? html`<button class="chip" data-act="copyWeek">${icon('copy')}Vorwoche übernehmen</button>` : ''}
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

// + at a day: that day is preselected; more days can be picked (decision 0028).
on('planDialog', async (el) => {
  const recipes = await api('recipes');
  if (!recipes.length) return toast('Erst ein Rezept hinzufügen, dann kann es eingeplant werden.');
  const start = fromIso(el.dataset.day);
  planForm({ recipes, recipeId: recipes[0].id, servings: recipes[0].servings, start, after: 'planner' });
});

// --- Change, move or remove a planned meal -----------------------------------------------
const byId = (id) => entries.find((p) => p.id === +id);

on('mealMenu', (el) => {
  const p = byId(el.dataset.id);
  const days = Array.from({ length: 28 }, (_, i) => addDays(state.week, i - 7));
  openDialog(html`
    <h3>${p.title}</h3>
    ${p.leftover_of ? html`<p class="mut">Reste vom ${dayShort(p.leftover_day)}.</p>` : ''}
    <div class="two">
      <label>Tag<select id="md">${days.map((d) => html`<option value="${iso(d)}" ${iso(d) === p.day ? html`selected` : ''}>${long(d)}</option>`)}</select></label>
      <label>Portionen<input id="mp" type="number" min="1" max="100" value="${p.servings}"></label>
    </div>
    <div class="actions">
      <button class="btn danger" data-act="deletePlan" data-id="${p.id}">${icon('delete')}Entfernen</button>
      <button class="btn secondary" data-act="closeDialog">Abbrechen</button>
      <button class="btn" data-act="saveMeal" data-id="${p.id}">Speichern</button>
    </div>`);
});

on('saveMeal', async (el) => {
  const p = byId(el.dataset.id);
  const day = $('#md').value;
  await api('plan/' + p.id, 'PUT', { day, servings: +$('#mp').value || null });
  closeDialog();
  await render();
  if (day !== p.day) toast(`„${p.title}“ verschoben auf ${long(fromIso(day))}`);
});

// Removed at once; "Rückgängig" plans it again (and puts it back on the list if it was there).
on('deletePlan', async (el) => {
  const p = byId(el.dataset.id);
  await api('plan/' + p.id, 'DELETE');
  closeDialog();
  await render();
  toast(`„${p.title}“ entfernt`, {
    action: 'Rückgängig',
    run: async () => {
      const again = await api('plan', 'POST', { day: p.day, recipe_id: p.recipe_id, servings: p.servings, leftover_of: p.leftover_of })
        .catch(() => api('plan', 'POST', { day: p.day, recipe_id: p.recipe_id, servings: p.servings })); // cook day gone meanwhile
      if (p.list_id) await api('shopping/recipes', 'POST', { plan_id: again.id });
      return render();
    },
  });
});

// Cart chip: on the list after the check dialog (what's still at home stays off), or off it.
on('toggleCart', async (el) => {
  const listId = el.dataset.list;
  if (listId) {
    await api('shopping/recipes/' + listId, 'DELETE');
    return render();
  }
  const p = byId(el.dataset.plan);
  return checkDialog({
    recipe: await api('recipes/' + p.recipe_id),
    servings: p.servings,
    save: async (excluded) => {
      await api('shopping/recipes', 'POST', { plan_id: p.id, excluded });
      closeDialog();
      return render();
    },
  });
});

// Put the displayed week on the list; in the current week only from today on.
// Pantry staples stay off, leftover days are skipped (their cook day buys for them).
on('weekToList', async () => {
  const start = iso(state.week);
  const end = iso(addDays(state.week, 7));
  const today = iso(new Date());
  await api('shopping/recipes/range', 'POST', { start: today > start && today < end ? today : start, end });
  state.tab = 'shop';
  return render();
});

on('copyWeek', async () => {
  const { added, ids } = await api('plan/copy', 'POST', { source: iso(addDays(state.week, -7)), target: iso(state.week) });
  await render();
  toast(`${added} ${added === 1 ? 'Gericht' : 'Gerichte'} aus der Vorwoche übernommen`, {
    action: 'Rückgängig',
    run: async () => {
      for (const id of ids) await api('plan/' + id, 'DELETE');
      return render();
    },
  });
});

// "Was kochen wir?": well rated recipes not cooked for a while, from the server.
on('suggestMeals', async () => {
  const today = new Date();
  const start = iso(state.week) > iso(today) ? state.week : today;
  const list = await api(`plan/suggestions?start=${iso(start)}`);
  openDialog(html`
    <h3>Was kochen wir?</h3>
    <p class="mut">Gut bewertete Rezepte, die länger nicht dran waren.</p>
    ${list.length ? list.map((r) => html`
      <div class="card" data-act="planSuggestion" data-id="${r.id}" data-servings="${r.servings}" data-start="${iso(start)}">
        ${thumb(r.thumbnail, r.title)}<b>${r.title}<small>${r.rating ? html`${ratingStars(r.rating)} · ` : ''}${cookedText(r)}</small></b>
        <span class="icon-btn" aria-hidden="true">${icon('plan')}</span>
      </div>`)
      : html`<p class="empty">Keine Vorschläge: alle Rezepte sind schon geplant oder gerade erst gekocht worden.</p>`}
    <div class="actions"><button class="btn secondary" data-act="closeDialog">Schließen</button></div>`, { cls: 'suggest' });
});
on('planSuggestion', (el) => planForm({
  recipeId: +el.dataset.id,
  servings: +el.dataset.servings,
  start: fromIso(el.dataset.start),
  after: 'planner',
  back: html`<button class="btn secondary" data-act="suggestMeals">Zurück</button>`,
}));
