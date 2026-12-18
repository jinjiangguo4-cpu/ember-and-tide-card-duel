// The card pool of Ember & Tide: four suits, four spells, one shared deck recipe.
// A card definition is plain data; the engine turns it into a live creature or spell.

export const SUITS = {
  ember: { label: "Ember", glyph: "▲", homeLane: 0 },
  tide: { label: "Tide", glyph: "≈", homeLane: 1 },
  grove: { label: "Grove", glyph: "✿", homeLane: 2 },
  star: { label: "Star", glyph: "✦", homeLane: -1 },
};

export const LANES = [
  { id: "cinder", name: "Cinder Steps", suit: "ember", note: "ember hits +1 here" },
  { id: "moonpool", name: "Moon Pool", suit: "tide", note: "tide hits +1 here" },
  { id: "thorn", name: "Thorn Hollow", suit: "grove", note: "grove hits +1 here" },
];

// keywords: rush (attacks at once), guard (must be attacked first),
// ward (ignores the first hit), drain (heals its keeper for damage dealt).
// onPlay: spark (burn the enemy keeper), mend (heal your keeper), draw (take cards).
export const CARD_POOL = [
  { id: "cinder-imp", name: "Cinder Imp", suit: "ember", cost: 1, atk: 2, hp: 1, keywords: ["rush"], text: "Rush. It arrives already laughing." },
  { id: "ash-hound", name: "Ash Hound", suit: "ember", cost: 2, atk: 3, hp: 2, keywords: [], text: "It tracks by the smell of burnt letters." },
  { id: "kiln-witch", name: "Kiln Witch", suit: "ember", cost: 3, atk: 3, hp: 3, keywords: [], onPlay: { spark: 1 }, text: "Spark 1 — burns the enemy keeper for 1." },
  { id: "forge-golem", name: "Forge Golem", suit: "ember", cost: 4, atk: 4, hp: 6, keywords: ["guard"], text: "Guard. Nothing passes the anvil." },
  { id: "ember-roc", name: "Ember Roc", suit: "ember", cost: 5, atk: 6, hp: 4, keywords: ["rush"], onPlay: { spark: 2 }, text: "Rush. Spark 2 — its shadow is a second fire." },

  { id: "puddle-sprite", name: "Puddle Sprite", suit: "tide", cost: 1, atk: 1, hp: 3, keywords: [], onPlay: { draw: 1 }, text: "Draw a card. Small water, deep pockets." },
  { id: "mist-archer", name: "Mist Archer", suit: "tide", cost: 2, atk: 2, hp: 3, keywords: [], onPlay: { spark: 1 }, text: "Spark 1 — an arrow you hear, not see." },
  { id: "pearl-oracle", name: "Pearl Oracle", suit: "tide", cost: 3, atk: 2, hp: 4, keywords: [], onPlay: { draw: 1 }, text: "Draw a card. She reads tomorrow in the foam." },
  { id: "tide-serpent", name: "Tide Serpent", suit: "tide", cost: 4, atk: 5, hp: 5, keywords: [], text: "The river, deciding to stand up." },
  { id: "leviathan-pup", name: "Leviathan Pup", suit: "tide", cost: 6, atk: 7, hp: 7, keywords: ["guard"], text: "Guard. Still teething on shipwrecks." },

  { id: "sproutling", name: "Sproutling", suit: "grove", cost: 1, atk: 1, hp: 2, keywords: [], onPlay: { mend: 2 }, text: "Mend 2 — heal your keeper for 2." },
  { id: "bloom-dryad", name: "Bloom Dryad", suit: "grove", cost: 2, atk: 2, hp: 3, keywords: [], onPlay: { mend: 3 }, text: "Mend 3 — heal your keeper for 3." },
  { id: "foxglove-trickster", name: "Foxglove Trickster", suit: "grove", cost: 2, atk: 3, hp: 1, keywords: ["rush", "drain"], text: "Rush, Drain. Pretty, poisonous, polite." },
  { id: "thorn-bear", name: "Thorn Bear", suit: "grove", cost: 3, atk: 3, hp: 5, keywords: ["guard"], text: "Guard. Hug it and lose the argument." },
  { id: "elder-treant", name: "Elder Treant", suit: "grove", cost: 6, atk: 6, hp: 9, keywords: ["guard"], text: "Guard. It remembers when the lanes were seeds." },

  { id: "moth-acolyte", name: "Moth Acolyte", suit: "star", cost: 2, atk: 2, hp: 2, keywords: ["ward"], text: "Ward — ignores the first hit. Star is wild: at home on any lane." },
  { id: "void-owl", name: "Void Owl", suit: "star", cost: 3, atk: 3, hp: 4, keywords: ["ward"], text: "Ward — ignores the first hit. It blinks in constellations." },
  { id: "comet-knight", name: "Comet Knight", suit: "star", cost: 4, atk: 5, hp: 3, keywords: ["rush"], text: "Rush. Late for everything except the duel." },
  { id: "eclipse-dancer", name: "Eclipse Dancer", suit: "star", cost: 5, atk: 5, hp: 5, keywords: ["drain", "ward"], text: "Drain, Ward. She steps where the light was." },
  { id: "starforge-titan", name: "Starforge Titan", suit: "star", cost: 7, atk: 8, hp: 8, keywords: ["guard", "ward"], text: "Guard, Ward. The anvil the other anvils pray to." },
];

export const SPELLS = [
  { id: "kindling", name: "Kindling", suit: "ember", cost: 1, spell: "kindling", text: "Your strongest ally gains +2/+2. No ally? Draw a card instead." },
  { id: "moonwell", name: "Moonwell", suit: "tide", cost: 2, spell: "moonwell", text: "Heal your keeper for 5 and draw a card." },
  { id: "cinderstorm", name: "Cinderstorm", suit: "ember", cost: 3, spell: "cinderstorm", text: "Deal 2 damage to every enemy creature." },
  { id: "second-dawn", name: "Second Dawn", suit: "star", cost: 4, spell: "second-dawn", text: "Draw 2 cards and gain 2 energy this turn." },
];

export const ALL_CARDS = [...CARD_POOL, ...SPELLS];
export const CARD_BY_ID = new Map(ALL_CARDS.map((card) => [card.id, card]));

// Both keepers duel with the same 36-card recipe: two copies of the cheap
// creatures, one of each giant and spell, so suits can be built around.
export function buildDeckRecipe() {
  const recipe = [];
  for (const card of CARD_POOL) {
    recipe.push(card.id);
    if (card.cost <= 3) recipe.push(card.id);
  }
  for (const spell of SPELLS) recipe.push(spell.id);
  return recipe;
}

export function cardValue(card) {
  if (card.spell) return card.cost * 2 + 1;
  let value = card.atk * 2 + card.hp;
  if (card.keywords.includes("rush")) value += 2;
  if (card.keywords.includes("guard")) value += 2;
  if (card.keywords.includes("ward")) value += 3;
  if (card.keywords.includes("drain")) value += 2;
  if (card.onPlay) value += Object.values(card.onPlay)[0] * 2;
  return value;
}
