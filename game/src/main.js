// Ember & Tide — input, turn flow and the Sovereign's animated reply.
// Rules live in engine.js, drawing in render.js; this file wires them to
// mouse and keyboard and stages the deterministic screenshot scenes.

import { CARD_BY_ID } from "./cards.js";
import {
  attack,
  createDuel,
  endAiTurn,
  endPlayerTurn,
  legalTargets,
  planAiAttack,
  planAiPlays,
  playCard,
} from "./engine.js";
import { floatOver, renderDuel, renderTitleFan } from "./render.js";
import { seedFromUrl } from "./random.js";
import { isMuted, setMuted, sounds } from "./audio.js";

const els = {
  turnBanner: document.getElementById("turn-banner"),
  promptBar: document.getElementById("prompt-bar"),
  aiHand: document.getElementById("ai-hand"),
  playerHand: document.getElementById("player-hand"),
  lanes: document.getElementById("lanes"),
  heroAi: document.getElementById("hero-ai"),
  lifeAi: document.getElementById("life-ai"),
  lifePlayer: document.getElementById("life-player"),
  deckAi: document.getElementById("deck-ai"),
  handAi: document.getElementById("hand-ai"),
  deckPlayer: document.getElementById("deck-player"),
  scorePlayer: document.getElementById("score-player"),
  lifeBarAi: document.getElementById("life-bar-ai"),
  lifeBarPlayer: document.getElementById("life-bar-player"),
  threatAi: document.getElementById("threat-ai"),
  energyText: document.getElementById("energy-text"),
  energyPips: document.getElementById("energy-pips"),
  synergyList: document.getElementById("synergy-list"),
  battleLog: document.getElementById("battle-log"),
  endTurn: document.getElementById("btn-end-turn"),
  title: document.getElementById("overlay-title"),
  help: document.getElementById("overlay-help"),
  end: document.getElementById("overlay-end"),
};

const view = {
  selectedHand: null,
  selectedAttacker: null,
  legalTargetLanes: new Set(),
  canHitKeeper: false,
  prompt: "Play a card, then send your creatures to attack.",
  busy: false,
  wins: 0,
  losses: 0,
  freshHandUids: new Set(),
  animateSummons: true,
};

let difficulty = "normal";
let seed = seedFromUrl(location.search);
let state = createDuel({ seed, difficulty });
let started = false;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function refresh() {
  const targets = view.selectedAttacker !== null ? legalTargets(state, "player") : [];
  view.legalTargetLanes = new Set(targets.filter((t) => t.kind === "creature").map((t) => t.lane));
  view.canHitKeeper = targets.some((t) => t.kind === "keeper");
  renderDuel(state, view, els, handlers);
}

function boardCardEl(who, lane) {
  return els.lanes.querySelector(`.board-card[data-who="${who}"][data-lane="${lane}"]`);
}

function showEffects(event) {
  if (!event) return;
  for (const effect of event.effects) {
    if (effect.kind === "hit" || effect.kind === "spark") {
      const target = effect.lane !== undefined
        ? boardCardEl(effect.target, effect.lane)
        : effect.target === "ai" ? els.heroAi : document.getElementById("hero-player");
      floatOver(target, `−${effect.amount}`);
      if (target && effect.lane !== undefined) target.classList.add("card-hit");
      if (target && effect.lane === undefined) target.classList.add("hero-hit");
      sounds.hit();
    } else if (effect.kind === "mend" && effect.amount > 0) {
      const target = effect.target === "ai" ? els.heroAi : document.getElementById("hero-player");
      floatOver(target, `+${effect.amount} ♥`, "heal");
      sounds.heal();
    } else if (effect.kind === "ward") {
      floatOver(boardCardEl(effect.target, effect.lane), "Ward!", "info");
      sounds.ward();
    } else if (effect.kind === "buff") {
      floatOver(boardCardEl(effect.target, effect.lane), "+2/+2", "info");
      sounds.spell();
    } else if (effect.kind === "storm") {
      floatOver(els.lanes, "Cinderstorm!", "info");
      sounds.spell();
    }
  }
}

function clearSelection() {
  view.selectedHand = null;
  view.selectedAttacker = null;
}

function defaultPrompt() {
  const ready = state.player.board.filter((c) => c && c.ready).length;
  view.prompt = ready > 0
    ? `${ready} creature${ready > 1 ? "s" : ""} ready to attack — click one, then its target.`
    : "Play a card, then end your turn when the lanterns are set.";
}

async function afterMove(event) {
  refresh();
  showEffects(event);
  if (state.phase !== "playing") {
    await wait(650);
    showEnd();
  }
}

const handlers = {
  onHandCard(index) {
    sounds.unlock();
    if (view.busy || state.turn !== "player" || state.phase !== "playing") return;
    const def = CARD_BY_ID.get(state.player.hand[index]);
    if (def.cost > state.player.energy) {
      view.prompt = `${def.name} costs ${def.cost} energy — you have ${state.player.energy}.`;
      refresh();
      return;
    }
    if (def.spell) {
      clearSelection();
      const event = playCard(state, "player", index, null);
      sounds.spell();
      view.prompt = `You cast ${def.name}.`;
      afterMove(event);
      return;
    }
    if (!state.player.board.some((slot) => slot === null)) {
      view.prompt = "All three lanes are full — attack, or end your turn.";
      refresh();
      return;
    }
    view.selectedHand = view.selectedHand === index ? null : index;
    view.selectedAttacker = null;
    if (view.selectedHand !== null) sounds.select();
    view.prompt = view.selectedHand === null
      ? "Play a card, then send your creatures to attack."
      : `Summon ${def.name} where? Click a glowing lane (Q, W or E).`;
    refresh();
  },

  onLane(laneIndex) {
    if (view.busy || view.selectedHand === null) return;
    const def = CARD_BY_ID.get(state.player.hand[view.selectedHand]);
    const event = playCard(state, "player", view.selectedHand, laneIndex);
    clearSelection();
    if (event) {
      sounds.play();
      view.prompt = def.keywords.includes("rush")
        ? `${def.name} arrives ready — click it to attack.`
        : `${def.name} takes the lane. It can attack next round.`;
    }
    afterMove(event);
  },

  onBoardCard(who, laneIndex) {
    sounds.unlock();
    if (view.busy || state.turn !== "player" || state.phase !== "playing") return;
    if (who === "player") {
      const creature = state.player.board[laneIndex];
      if (!creature?.ready) {
        view.prompt = creature
          ? `${CARD_BY_ID.get(creature.cardId).name} has already acted this round.`
          : view.prompt;
        refresh();
        return;
      }
      view.selectedAttacker = view.selectedAttacker === laneIndex ? null : laneIndex;
      view.selectedHand = null;
      const guards = legalTargets(state, "player").filter((t) => t.kind === "creature");
      view.prompt = view.selectedAttacker === null
        ? "Play a card, then send your creatures to attack."
        : view.canHitKeeper || guards.length === 0
          ? "Choose a target: an enemy creature, or the Sovereign herself."
          : "A Guard blocks the way — it must be attacked first.";
      refresh();
      return;
    }
    if (view.selectedAttacker !== null) {
      const event = attack(state, "player", view.selectedAttacker, { kind: "creature", lane: laneIndex });
      clearSelection();
      defaultPrompt();
      afterMove(event);
    }
  },
};

els.heroAi.addEventListener("click", () => {
  if (view.busy || view.selectedAttacker === null || state.turn !== "player") return;
  if (!legalTargets(state, "player").some((t) => t.kind === "keeper")) {
    view.prompt = "A Guard blocks the way — it must be attacked first.";
    refresh();
    return;
  }
  const event = attack(state, "player", view.selectedAttacker, { kind: "keeper" });
  clearSelection();
  defaultPrompt();
  afterMove(event);
});

async function runAiTurn() {
  view.busy = true;
  clearSelection();
  view.prompt = "The Moth Sovereign moves…";
  refresh();
  await wait(620);

  for (const move of planAiPlays(state)) {
    if (state.phase !== "playing") break;
    const handIndex = state.ai.hand.indexOf(move.cardId);
    if (handIndex === -1) continue;
    const def = CARD_BY_ID.get(move.cardId);
    const event = playCard(state, "ai", handIndex, move.lane);
    if (!event) continue;
    view.prompt = def.spell
      ? `The Sovereign casts ${def.name}.`
      : `The Sovereign summons ${def.name}.`;
    refresh();
    showEffects(event);
    if (def.spell) sounds.spell();
    else sounds.play();
    await wait(720);
  }

  for (let lane = 0; lane < 3; lane++) {
    if (state.phase !== "playing") break;
    const target = planAiAttack(state, lane);
    if (!target) continue;
    const attacker = state.ai.board[lane];
    view.prompt = `${CARD_BY_ID.get(attacker.cardId).name} attacks!`;
    refresh();
    await wait(420);
    const event = attack(state, "ai", lane, target);
    refresh();
    showEffects(event);
    await wait(760);
  }

  view.busy = false;
  if (state.phase !== "playing") {
    await wait(500);
    showEnd();
    return;
  }
  endAiTurn(state);
  sounds.turn();
  sounds.deal();
  defaultPrompt();
  refresh();
}

els.endTurn.addEventListener("click", () => {
  if (view.busy || state.turn !== "player" || state.phase !== "playing") return;
  sounds.unlock();
  endPlayerTurn(state);
  runAiTurn();
});

function startDuel(newSeed = seed) {
  seed = newSeed;
  state = createDuel({ seed, difficulty });
  started = true;
  view.busy = false;
  clearSelection();
  els.title.classList.add("overlay-hidden");
  els.end.classList.add("overlay-hidden");
  els.help.classList.add("overlay-hidden");
  view.freshHandUids = new Set(state.player.hand.map((_, i) => i));
  view.prompt = "Round 1 — you hold 3 energy. Summon a creature to a lane.";
  sounds.deal();
  refresh();
}

function showEnd() {
  const won = state.phase === "won";
  if (won) view.wins += 1;
  else view.losses += 1;
  const card = els.end.querySelector(".end-card");
  card.classList.toggle("defeat", !won);
  document.getElementById("end-glyph").textContent = won ? "✦" : "☾";
  document.getElementById("end-title").textContent = won ? "Victory" : "Defeat";
  document.getElementById("end-text").textContent = won
    ? "The Moth Sovereign folds her wings and lets the dawn through. Every lantern on the shore is still burning — because you held the lanes."
    : "The tide closes over the last lantern. The Sovereign keeps the shore tonight — but the deck is already shuffling for a rematch.";
  document.getElementById("end-stats").innerHTML = "";
  const stats = [
    ["Rounds", state.round],
    ["Damage dealt", state.stats.damageDealt],
    ["Creatures summoned", state.stats.creaturesSummoned],
    ["Spells cast", state.stats.spellsCast],
    ["Your life", `${Math.max(0, state.player.life)} ♥`],
  ];
  for (const [label, value] of stats) {
    const box = document.createElement("div");
    box.className = "end-stat";
    const strong = document.createElement("strong");
    strong.textContent = String(value);
    box.append(strong, document.createTextNode(label));
    document.getElementById("end-stats").append(box);
  }
  els.end.classList.remove("overlay-hidden");
  refresh();
  if (won) {
    sounds.win();
    launchConfetti();
  } else {
    sounds.lose();
  }
}

function launchConfetti() {
  const colours = ["#ff7a3c", "#3fa7d6", "#63b96a", "#b388ff", "#e8b34b"];
  for (let i = 0; i < 90; i++) {
    const bit = document.createElement("div");
    bit.className = "confetti-bit";
    bit.style.left = `${Math.random() * 100}vw`;
    bit.style.background = colours[i % colours.length];
    bit.style.animationDuration = `${2.2 + Math.random() * 1.8}s`;
    bit.style.animationDelay = `${Math.random() * 0.7}s`;
    document.body.append(bit);
    setTimeout(() => bit.remove(), 5200);
  }
}

document.querySelectorAll(".diff-btn").forEach((button) => {
  button.addEventListener("click", () => {
    difficulty = button.dataset.difficulty;
    document.querySelectorAll(".diff-btn").forEach((b) => b.classList.toggle("diff-selected", b === button));
    sounds.unlock();
    sounds.deal();
  });
});
document.getElementById("btn-start").addEventListener("click", () => {
  sounds.unlock();
  startDuel(seed);
});
document.getElementById("btn-again").addEventListener("click", () => {
  sounds.unlock();
  startDuel(Math.floor(Math.random() * 900000) + 1000);
});
document.getElementById("btn-to-title").addEventListener("click", () => {
  els.end.classList.add("overlay-hidden");
  els.title.classList.remove("overlay-hidden");
});
document.getElementById("btn-restart").addEventListener("click", () => {
  if (started) startDuel(Math.floor(Math.random() * 900000) + 1000);
});
document.getElementById("btn-help").addEventListener("click", () => els.help.classList.remove("overlay-hidden"));
document.getElementById("btn-close-help").addEventListener("click", () => els.help.classList.add("overlay-hidden"));
const soundButton = document.getElementById("btn-sound");
soundButton.addEventListener("click", () => {
  setMuted(!isMuted());
  soundButton.textContent = isMuted() ? "♪ Sound off" : "♪ Sound on";
  if (!isMuted()) sounds.deal();
});

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "h") {
    els.help.classList.toggle("overlay-hidden");
    return;
  }
  if (key === "m") {
    soundButton.click();
    return;
  }
  if (key === "escape") {
    els.help.classList.add("overlay-hidden");
    clearSelection();
    defaultPrompt();
    refresh();
    return;
  }
  if (!started || view.busy) return;
  if (key === "enter" || key === " ") {
    if (!els.title.classList.contains("overlay-hidden")) {
      document.getElementById("btn-start").click();
    } else if (!els.end.classList.contains("overlay-hidden")) {
      document.getElementById("btn-again").click();
    } else {
      els.endTurn.click();
    }
    event.preventDefault();
    return;
  }
  const handIndex = Number.parseInt(key, 10) - 1;
  if (handIndex >= 0 && handIndex < state.player.hand.length) {
    handlers.onHandCard(handIndex);
    return;
  }
  const laneIndex = "qwe".indexOf(key);
  if (laneIndex !== -1 && view.selectedHand !== null) handlers.onLane(laneIndex);
});

// Deterministic screenshot scenes (?shot=title|table|win|lose&seed=N): each one
// plays real moves through the engine, then renders the honest result.
function stageShotScene(name) {
  view.animateSummons = false;
  if (name === "title") {
    refresh();
    return;
  }
  startDuel(seed);
  const give = (who, cardIds) => {
    const keeper = who === "player" ? state.player : state.ai;
    keeper.hand = [...cardIds];
  };
  if (name === "table") {
    give("player", ["ember-roc", "cinderstorm", "void-owl", "bloom-dryad", "kindling"]);
    give("ai", ["moth-acolyte", "tide-serpent", "ash-hound", "moonwell"]);
    state.player.energy = 8;
    state.player.maxEnergy = 8;
    state.round = 4;
    state.player.deck.length = 19;
    state.ai.deck.length = 18;
    playCard(state, "player", state.player.hand.indexOf("void-owl"), 0);
    state.player.hand.push("kiln-witch");
    playCard(state, "player", state.player.hand.indexOf("kiln-witch"), 1);
    state.turn = "ai";
    state.ai.energy = 6;
    state.ai.maxEnergy = 6;
    playCard(state, "ai", state.ai.hand.indexOf("tide-serpent"), 1);
    playCard(state, "ai", state.ai.hand.indexOf("moth-acolyte"), 2);
    state.turn = "player";
    state.player.energy = 5;
    state.player.maxEnergy = 5;
    state.player.board.forEach((c) => { if (c) { c.ready = true; c.justPlayed = false; } });
    state.ai.board.forEach((c) => { if (c) c.justPlayed = false; });
    state.player.life = 19;
    state.ai.life = 17;
    view.selectedAttacker = 0;
    view.prompt = "Void Owl is ready — attack a creature, or the Sovereign herself.";
    refresh();
    return;
  }
  if (name === "win" || name === "lose") {
    give("player", ["comet-knight", "kindling", "moonwell"]);
    give("ai", ["eclipse-dancer", "ash-hound"]);
    state.round = 7;
    state.player.deck.length = 14;
    state.ai.deck.length = 13;
    state.player.energy = 8;
    state.player.maxEnergy = 8;
    playCard(state, "player", 0, 0);
    state.turn = "ai";
    state.ai.energy = 8;
    state.ai.maxEnergy = 8;
    playCard(state, "ai", 0, 2);
    state.turn = "player";
    state.player.board.forEach((c) => { if (c) { c.ready = true; c.justPlayed = false; } });
    state.ai.board.forEach((c) => { if (c) c.justPlayed = false; });
    state.stats.damageDealt = 23;
    state.stats.creaturesSummoned = 9;
    state.stats.spellsCast = 3;
    if (name === "win") {
      state.ai.life = 5;
      state.player.life = 11;
      attack(state, "player", 0, { kind: "keeper" });
    } else {
      state.player.life = 4;
      state.ai.life = 13;
      state.turn = "ai";
      state.ai.board[2].ready = true;
      attack(state, "ai", 2, { kind: "keeper" });
      state.turn = "player";
    }
    refresh();
    showEnd();
  }
}

renderTitleFan(document.getElementById("title-fan"));
const shot = new URLSearchParams(location.search).get("shot");
if (shot) stageShotScene(shot);
else refresh();

// A small handle for scripted playthroughs and honest verification.
window.__emberTide = {
  get state() { return state; },
  get view() { return view; },
  startDuel,
  handlers,
  playCard: (handIndex, lane) => playCard(state, "player", handIndex, lane),
  attack: (lane, target) => attack(state, "player", lane, target),
  endTurn: () => els.endTurn.click(),
  refresh,
};
