// Amounts of one ingredient in different units, shown as one (decision 0030): "2 EL + 100 ml"
// becomes "130 ml", and for a few ingredients with a known weight per spoon "50 g + 2 EL" becomes
// "80 g". Display only: the list keeps the items apart (each with its own check state).

const ML_PER = { EL: 15, TL: 5 };
// Grams per level tablespoon; a teaspoon is a third.
const GRAMS_PER_EL = {
  butter: 15, mehl: 10, zucker: 15, puderzucker: 10, 'brauner zucker': 15, honig: 20, kakao: 8, kakaopulver: 8,
  speisestärke: 10, stärke: 10, haferflocken: 8, quark: 20, frischkäse: 20, schmand: 20, 'saure sahne': 20,
  joghurt: 18, senf: 15, tomatenmark: 20, erdnussbutter: 16, marmelade: 20, grieß: 12, semmelbrösel: 8,
};
const SPOONS = ['EL', 'TL'];
const round = (a) => Math.round(a * 10) / 10;

// parts: [{amount, unit}] of one ingredient → the same, with spoons folded into g or ml where possible.
export function combineAmounts(name, parts) {
  const perEl = GRAMS_PER_EL[name.trim().toLowerCase()];
  const has = (unit) => parts.some((p) => p.unit === unit && p.amount != null);
  let grams = 0, ml = 0;
  const rest = [];
  for (const p of parts) {
    const spoon = SPOONS.includes(p.unit) && p.amount != null;
    if (p.amount != null && p.unit === 'g') grams += p.amount;
    else if (p.amount != null && p.unit === 'ml') ml += p.amount;
    else if (spoon && has('ml')) ml += p.amount * ML_PER[p.unit];
    else if (spoon && has('g') && perEl) grams += p.amount * perEl / (p.unit === 'TL' ? 3 : 1);
    else rest.push(p);
  }
  return [...(grams ? [{ amount: round(grams), unit: 'g' }] : []), ...(ml ? [{ amount: round(ml), unit: 'ml' }] : []), ...rest];
}
