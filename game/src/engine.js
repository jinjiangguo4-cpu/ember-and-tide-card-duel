// The duel engine: state, rules and the Moth Sovereign's choices.
// It knows nothing about the DOM — main.js feeds it moves and renders the result,
// which keeps every rule testable from a console or a scripted playthrough.

import { CARD_BY_ID, LANES, buildDeckRecipe, cardValue } from "./cards.js";
import { makeRng } from "./random.js";

export const DIFFICULTIES = {
  casual: { label: "Casual", aiLife: 20, aiBonusCards: 0, aiSharpness: 0.45 },
  normal: { label: "Normal", aiLife: 24, aiBonusCards: 0, aiSharpness: 0.8 },
  hard: { label: "Hard", aiLife: 28, aiBonusCards: 1, aiSharpness: 1 },
};

let nextUid = 1;

function makeKeeper(name, life) {
  return {
    name,
    life,
    maxLife: life,
    energy: 0,
    maxEnergy: 0,
    hand: [],
    deck: [],
    discard: [],
    board: [null, null, null],
    fatigue: 0,
  };
}

function makeCreature(cardId, owner) {
  const def = CARD_BY_ID.get(cardId);
  return {
    uid: nextUid++,
    cardId,
    owner,
    atk: def.atk,
    hp: def.hp,
    maxHp: def.hp,
    wardUp: def.keywords.includes("ward"),
    ready: def.keywords.includes("rush"),
    justPlayed: true,
  };
}

export function createDuel({ seed = 1, difficulty = "normal" } = {}) {
  const rng = makeRng(seed);
  const level = DIFFICULTIES[difficulty] ?? DIFFICULTIES.normal;
  const player = makeKeeper("Wren, Lantern Keeper", 24);
  const ai = makeKeeper("The Moth Sovereign", level.aiLife);
  player.deck = rng.shuffle(buildDeckRecipe());
  ai.deck = rng.shuffle(buildDeckRecipe());
  const state = {
    seed,
    difficulty,
    rng,
    player,
    ai,
    round: 1,
    turn: "player",
    phase: "playing", // playing | won | lost
    log: [],
    stats: { cardsPlayed: 0, damageDealt: 0, creaturesSummoned: 0, spellsCast: 0 },
    lastEvent: null,
  };
  drawCards(state, player, 5);
  drawCards(state, ai, 5 + level.aiBonusCards);
  beginTurn(state, player, true);
  pushLog(state, "The lanterns are lit. Your move, Keeper.");
  return state;
}

export function pushLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 14) state.log.length = 14;
}

export function keeperOf(state, who) {
  return who === "player" ? state.player : state.ai;
}

export function foeOf(state, who) {
  return who === "player" ? state.ai : state.player;
}

export function drawCards(state, keeper, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (keeper.deck.length === 0) {
      keeper.fatigue += 1;
      keeper.life -= keeper.fatigue;
      pushLog(state, `${keeper.name} reaches for a card that is not there (−${keeper.fatigue} ♥).`);
      checkEnd(state);
      continue;
    }
    const cardId = keeper.deck.pop();
    keeper.hand.push(cardId);
    drawn.push(cardId);
  }
  return drawn;
}

function beginTurn(state, keeper, isOpening = false) {
  keeper.maxEnergy = Math.min(8, 2 + state.round);
  keeper.energy = keeper.maxEnergy;
  for (const creature of keeper.board) {
    if (creature) {
      creature.ready = true;
      creature.justPlayed = false;
    }
  }
  if (!isOpening) drawCards(state, keeper, 1);
}

export function suitBannerUp(keeper, suit) {
  return keeper.board.filter((c) => c && CARD_BY_ID.get(c.cardId).suit === suit).length >= 2;
}

// Effective attack folds in the home-lane bonus and the suit banner, so the
// number printed on a board card is always the number it will hit for.
export function effectiveAttack(state, who, laneIndex) {
  const keeper = keeperOf(state, who);
  const creature = keeper.board[laneIndex];
  if (!creature) return 0;
  const def = CARD_BY_ID.get(creature.cardId);
  let atk = creature.atk;
  if (def.suit === "star" || LANES[laneIndex].suit === def.suit) atk += 1;
  if (suitBannerUp(keeper, def.suit)) atk += 1;
  return atk;
}

export function threatOf(state, who) {
  let total = 0;
  for (let lane = 0; lane < 3; lane++) total += effectiveAttack(state, who, lane);
  return total;
}

export function guardsOf(keeper) {
  return keeper.board
    .map((creature, lane) => ({ creature, lane }))
    .filter(({ creature }) => creature && CARD_BY_ID.get(creature.cardId).keywords.includes("guard"));
}

export function canPlayCard(state, who, handIndex, laneIndex = null) {
  if (state.phase !== "playing" || state.turn !== who) return false;
  const keeper = keeperOf(state, who);
  const cardId = keeper.hand[handIndex];
  if (!cardId) return false;
  const def = CARD_BY_ID.get(cardId);
  if (def.cost > keeper.energy) return false;
  if (def.spell) return true;
  return laneIndex !== null && keeper.board[laneIndex] === null;
}

// Plays a hand card. Creatures need a free lane; spells resolve at once.
// Returns an event describing what happened, for animation and sound.
export function playCard(state, who, handIndex, laneIndex = null) {
  if (!canPlayCard(state, who, handIndex, laneIndex)) return null;
  const keeper = keeperOf(state, who);
  const foe = foeOf(state, who);
  const [cardId] = keeper.hand.splice(handIndex, 1);
  const def = CARD_BY_ID.get(cardId);
  keeper.energy -= def.cost;
  if (who === "player") {
    state.stats.cardsPlayed += 1;
    if (def.spell) state.stats.spellsCast += 1;
    else state.stats.creaturesSummoned += 1;
  }
  const event = { type: "play", who, cardId, lane: laneIndex, effects: [] };

  if (def.spell) {
    keeper.discard.push(cardId);
    resolveSpell(state, who, def, event);
    pushLog(state, `${keeper.name} casts ${def.name}.`);
    checkEnd(state);
    state.lastEvent = event;
    return event;
  }

  const creature = makeCreature(cardId, who);
  keeper.board[laneIndex] = creature;
  pushLog(state, `${keeper.name} summons ${def.name} to ${LANES[laneIndex].name}.`);
  if (def.onPlay?.spark) {
    foe.life -= def.onPlay.spark;
    event.effects.push({ kind: "spark", target: foe === state.ai ? "ai" : "player", amount: def.onPlay.spark });
    if (who === "player") state.stats.damageDealt += def.onPlay.spark;
    pushLog(state, `${def.name} sparks ${foe.name} for ${def.onPlay.spark}.`);
  }
  if (def.onPlay?.mend) {
    const healed = Math.min(def.onPlay.mend, keeper.maxLife - keeper.life);
    keeper.life += healed;
    event.effects.push({ kind: "mend", target: who, amount: healed });
  }
  if (def.onPlay?.draw) {
    drawCards(state, keeper, def.onPlay.draw);
    event.effects.push({ kind: "draw", target: who, amount: def.onPlay.draw });
  }
  checkEnd(state);
  state.lastEvent = event;
  return event;
}

function resolveSpell(state, who, def, event) {
  const keeper = keeperOf(state, who);
  const foe = foeOf(state, who);
  if (def.spell === "kindling") {
    let bestLane = -1;
    let bestAtk = -1;
    keeper.board.forEach((creature, lane) => {
      if (creature && effectiveAttack(state, who, lane) > bestAtk) {
        bestAtk = effectiveAttack(state, who, lane);
        bestLane = lane;
      }
    });
    if (bestLane === -1) {
      drawCards(state, keeper, 1);
      event.effects.push({ kind: "draw", target: who, amount: 1 });
    } else {
      const creature = keeper.board[bestLane];
      creature.atk += 2;
      creature.hp += 2;
      creature.maxHp += 2;
      event.effects.push({ kind: "buff", target: who, lane: bestLane, amount: 2 });
      pushLog(state, `${CARD_BY_ID.get(creature.cardId).name} catches fire: +2/+2.`);
    }
  } else if (def.spell === "moonwell") {
    const healed = Math.min(5, keeper.maxLife - keeper.life);
    keeper.life += healed;
    drawCards(state, keeper, 1);
    event.effects.push({ kind: "mend", target: who, amount: healed });
  } else if (def.spell === "cinderstorm") {
    for (let lane = 0; lane < 3; lane++) {
      const creature = foe.board[lane];
      if (creature) damageCreature(state, foe, lane, 2, event);
    }
    event.effects.push({ kind: "storm", target: who === "player" ? "ai" : "player", amount: 2 });
  } else if (def.spell === "second-dawn") {
    drawCards(state, keeper, 2);
    keeper.energy += 2;
    event.effects.push({ kind: "draw", target: who, amount: 2 });
  }
}

// Damage to a creature, honouring ward; removes it at 0 health.
export function damageCreature(state, keeper, lane, amount, event = null) {
  const creature = keeper.board[lane];
  if (!creature || amount <= 0) return 0;
  const def = CARD_BY_ID.get(creature.cardId);
  if (creature.wardUp) {
    creature.wardUp = false;
    pushLog(state, `${def.name}'s ward shatters — no damage taken.`);
    if (event) event.effects.push({ kind: "ward", target: keeper === state.ai ? "ai" : "player", lane, amount: 0 });
    return 0;
  }
  creature.hp -= amount;
  if (event) event.effects.push({ kind: "hit", target: keeper === state.ai ? "ai" : "player", lane, amount });
  if (creature.hp <= 0) {
    keeper.board[lane] = null;
    keeper.discard.push(creature.cardId);
    pushLog(state, `${def.name} is snuffed out.`);
    if (event) event.effects.push({ kind: "death", target: keeper === state.ai ? "ai" : "player", lane, amount });
  }
  return amount;
}

export function legalTargets(state, who) {
  const foe = foeOf(state, who);
  const guards = guardsOf(foe);
  if (guards.length > 0) return guards.map(({ lane }) => ({ kind: "creature", lane }));
  const targets = foe.board
    .map((creature, lane) => (creature ? { kind: "creature", lane } : null))
    .filter(Boolean);
  targets.push({ kind: "keeper" });
  return targets;
}

// One creature attacks. target is {kind:"keeper"} or {kind:"creature", lane}.
export function attack(state, who, laneIndex, target) {
  if (state.phase !== "playing" || state.turn !== who) return null;
  const keeper = keeperOf(state, who);
  const foe = foeOf(state, who);
  const creature = keeper.board[laneIndex];
  if (!creature || !creature.ready) return null;
  const legal = legalTargets(state, who);
  const isLegal = legal.some(
    (t) => t.kind === target.kind && (t.kind === "keeper" || t.lane === target.lane),
  );
  if (!isLegal) return null;

  const def = CARD_BY_ID.get(creature.cardId);
  const power = effectiveAttack(state, who, laneIndex);
  creature.ready = false;
  const event = { type: "attack", who, lane: laneIndex, target, power, effects: [] };

  if (target.kind === "keeper") {
    foe.life -= power;
    if (who === "player") state.stats.damageDealt += power;
    event.effects.push({ kind: "hit", target: who === "player" ? "ai" : "player", amount: power });
    pushLog(state, `${def.name} strikes ${foe.name} for ${power}.`);
  } else {
    const defender = foe.board[target.lane];
    const defenderDef = CARD_BY_ID.get(defender.cardId);
    const backPower = effectiveAttack(state, who === "player" ? "ai" : "player", target.lane);
    pushLog(state, `${def.name} (${power}) crashes into ${defenderDef.name} (${backPower}).`);
    damageCreature(state, foe, target.lane, power, event);
    if (keeper.board[laneIndex] === creature) {
      damageCreature(state, keeper, laneIndex, backPower, event);
    }
  }
  if (def.keywords.includes("drain") && power > 0) {
    const healed = Math.min(power, keeper.maxLife - keeper.life);
    if (healed > 0) {
      keeper.life += healed;
      event.effects.push({ kind: "mend", target: who, amount: healed });
      pushLog(state, `${def.name} drains ${healed} life back to ${keeper.name}.`);
    }
  }
  checkEnd(state);
  state.lastEvent = event;
  return event;
}

export function endPlayerTurn(state) {
  if (state.phase !== "playing" || state.turn !== "player") return;
  state.turn = "ai";
  beginTurn(state, state.ai);
  pushLog(state, "The Moth Sovereign stirs…");
}

export function endAiTurn(state) {
  if (state.phase !== "playing") return;
  state.round += 1;
  state.turn = "player";
  beginTurn(state, state.player);
  pushLog(state, `Round ${state.round}. The lanterns are yours again.`);
}

export function checkEnd(state) {
  if (state.phase !== "playing") return;
  if (state.ai.life <= 0) {
    state.phase = "won";
    pushLog(state, "The Sovereign's light gutters and goes out. Dawn holds.");
  } else if (state.player.life <= 0) {
    state.phase = "lost";
    pushLog(state, "Your lantern drowns. The tide keeps the shore tonight.");
  }
}

// ---- The Moth Sovereign ----
// Readable, counterable choices: it fills its home lanes, raises banners,
// trades up when it can, guards its life when low, and goes for the keeper
// when the way is open. Difficulty only blurs how often it finds the best move.

export function planAiPlays(state) {
  const ai = state.ai;
  const sharpness = DIFFICULTIES[state.difficulty].aiSharpness;
  const moves = [];
  let energy = ai.energy;
  const hand = [...ai.hand];
  const board = [...ai.board];

  const spellWorthIt = (def) => {
    if (def.spell === "cinderstorm") {
      const victims = state.player.board.filter((c) => c && c.hp <= 2 && !c.wardUp).length;
      const present = state.player.board.filter(Boolean).length;
      return victims >= 1 || present >= 2;
    }
    if (def.spell === "moonwell") return ai.life <= ai.maxLife - 4;
    if (def.spell === "kindling") return board.some(Boolean);
    return true; // second-dawn
  };

  for (;;) {
    let best = null;
    hand.forEach((cardId, handIndex) => {
      const def = CARD_BY_ID.get(cardId);
      if (def.cost > energy) return;
      if (def.spell) {
        if (!spellWorthIt(def)) return;
        const score = cardValue(def) + (def.spell === "cinderstorm" ? 4 : 0);
        if (!best || score > best.score) best = { handIndex, lane: null, score, cardId };
        return;
      }
      for (let lane = 0; lane < 3; lane++) {
        if (board[lane]) continue;
        let score = cardValue(def);
        if (def.suit === "star" || LANES[lane].suit === def.suit) score += 2;
        const suitCount = board.filter((c) => c && CARD_BY_ID.get(c.cardId).suit === def.suit).length;
        if (suitCount === 1) score += 4; // raising a banner
        if (ai.life <= 10 && def.keywords.includes("guard")) score += 5;
        if (!best || score > best.score) best = { handIndex, lane, score, cardId };
      }
    });
    if (!best) break;
    if (state.rng.next() > sharpness && moves.length === 0 && hand.length > 1) {
      // A casual Sovereign sometimes leads with a lesser card.
      const affordable = hand
        .map((cardId, handIndex) => ({ cardId, handIndex }))
        .filter(({ cardId }) => CARD_BY_ID.get(cardId).cost <= energy && !CARD_BY_ID.get(cardId).spell);
      const freeLanes = [0, 1, 2].filter((lane) => !board[lane]);
      if (affordable.length > 0 && freeLanes.length > 0) {
        const chosen = state.rng.pick(affordable);
        best = { handIndex: chosen.handIndex, lane: state.rng.pick(freeLanes), score: 0, cardId: chosen.cardId };
      }
    }
    const def = CARD_BY_ID.get(best.cardId);
    moves.push({ handIndex: best.handIndex, lane: best.lane, cardId: best.cardId });
    energy -= def.cost;
    hand.splice(best.handIndex, 1);
    // Later hand indexes shift; record by card and re-find at execution time.
    if (!def.spell) board[best.lane] = makeCreature(best.cardId, "ai");
    if (def.spell === "second-dawn") energy += 2;
  }
  return moves;
}

export function planAiAttack(state, laneIndex) {
  const ai = state.ai;
  const creature = ai.board[laneIndex];
  if (!creature || !creature.ready) return null;
  const power = effectiveAttack(state, "ai", laneIndex);
  const targets = legalTargets(state, "ai");
  const keeperTarget = targets.find((t) => t.kind === "keeper");
  const creatureTargets = targets.filter((t) => t.kind === "creature");

  if (keeperTarget && power >= state.player.life) return keeperTarget;

  let bestTrade = null;
  for (const target of creatureTargets) {
    const defender = state.player.board[target.lane];
    const defenderDef = CARD_BY_ID.get(defender.cardId);
    const backPower = effectiveAttack(state, "player", target.lane);
    const kills = !defender.wardUp && power >= defender.hp;
    const survives = creature.wardUp || backPower < creature.hp;
    let score = -Infinity;
    if (kills && survives) score = 10 + cardValue(defenderDef);
    else if (kills && cardValue(defenderDef) > cardValue(CARD_BY_ID.get(creature.cardId))) score = 6 + cardValue(defenderDef);
    else if (defenderDef.keywords.includes("guard")) score = 3 + power;
    if (score > (bestTrade?.score ?? -Infinity)) bestTrade = { target, score };
  }
  if (bestTrade && bestTrade.score > 0) return bestTrade.target;
  if (keeperTarget) {
    // A draining creature at low life always drinks from the keeper.
    const def = CARD_BY_ID.get(creature.cardId);
    if (def.keywords.includes("drain") && ai.life <= ai.maxLife - power) return keeperTarget;
    // Hold back a frail creature only if the player threatens lethal next turn.
    if (ai.life <= threatOf(state, "player") && creatureTargets.length > 0 && state.rng.next() < 0.7) {
      return creatureTargets[0];
    }
    return keeperTarget;
  }
  return creatureTargets[0] ?? null;
}
