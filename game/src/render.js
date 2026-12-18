// Rendering: turns duel state into the table you see — cards with readable
// costs, suits told apart by colour and glyph, heroes, lanes and the log.
// It only draws; main.js owns input and decides what a click means.

import { CARD_BY_ID, LANES, SUITS } from "./cards.js";
import { effectiveAttack, suitBannerUp, threatOf } from "./engine.js";

const KEYWORD_LABEL = { rush: "Rush", guard: "Guard", ward: "Ward", drain: "Drain" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function cardElement(cardId, { board = false, creature = null, attack = null } = {}) {
  const def = CARD_BY_ID.get(cardId);
  const suit = SUITS[def.suit];
  const card = el("div", `card card-${def.suit}${def.spell ? " card-spell" : ""}${board ? " board-card" : ""}`);
  card.dataset.cardId = cardId;

  const gem = el("div", "cost-gem");
  gem.append(el("span", "", String(def.cost)));
  gem.title = `Costs ${def.cost} energy`;
  card.append(gem);
  card.append(el("div", "card-name", def.name));

  const art = el("div", `card-art art-${def.suit}`);
  art.append(el("div", "art-rings"));
  art.append(el("div", "art-glyph", def.spell ? "✧" : suit.glyph));
  card.append(art);

  const suitLine = el("div", `card-suit suit-${def.suit}`,
    `${suit.glyph} ${suit.label}${def.spell ? " spell" : " creature"}`);
  card.append(suitLine);
  card.append(el("div", "card-text", def.text));

  const footer = el("div", "card-stats");
  if (def.spell) {
    footer.append(el("span", "keyword", "Spell"));
    footer.append(el("span", "keyword", `◆ ${def.cost}`));
  } else {
    const shownAtk = attack ?? def.atk;
    const shownHp = creature ? creature.hp : def.hp;
    const atkBadge = el("span", "stat-badge stat-atk", `⚔ ${shownAtk}`);
    atkBadge.title = "Attack";
    const keywords = el("span", "keyword-row");
    for (const keyword of def.keywords) keywords.append(el("span", "keyword", KEYWORD_LABEL[keyword]));
    const hpBadge = el("span", `stat-badge stat-hp${creature && creature.hp < creature.maxHp ? " hurt" : ""}`, `♥ ${shownHp}`);
    hpBadge.title = "Health";
    footer.append(atkBadge, keywords, hpBadge);
  }
  card.append(footer);
  if (creature?.wardUp) card.append(el("div", "ward-ring"));
  return card;
}

function renderAiHand(state, container) {
  container.replaceChildren();
  const count = state.ai.hand.length;
  for (let i = 0; i < count; i++) {
    const back = el("div", "card-back", "☾");
    const spread = count > 1 ? (i / (count - 1) - 0.5) : 0;
    back.style.transform = `rotate(${spread * 14}deg) translateY(${Math.abs(spread) * 10}px)`;
    back.title = "The Sovereign is holding this card";
    container.append(back);
  }
}

function renderPlayerHand(state, view, container, handlers) {
  container.replaceChildren();
  const hand = state.player.hand;
  hand.forEach((cardId, index) => {
    const def = CARD_BY_ID.get(cardId);
    const card = cardElement(cardId);
    const affordable = def.cost <= state.player.energy && state.turn === "player" && state.phase === "playing";
    card.classList.add(affordable ? "affordable" : "unaffordable");
    if (view.selectedHand === index) card.classList.add("selected");
    if (view.freshHandUids.has(index)) card.classList.add("deal-in");
    const spread = hand.length > 1 ? index / (hand.length - 1) - 0.5 : 0;
    card.style.transform = `rotate(${spread * 9}deg) translateY(${Math.abs(spread) * 16}px)`;
    card.style.zIndex = String(index + 1);
    const keyTag = el("span", "key-tag", String(index + 1));
    card.append(keyTag);
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${def.name}, costs ${def.cost}. ${def.text}`);
    card.addEventListener("click", () => handlers.onHandCard(index));
    container.append(card);
  });
  view.freshHandUids.clear();
}

function renderLanes(state, view, container, handlers) {
  container.replaceChildren();
  LANES.forEach((lane, laneIndex) => {
    const laneEl = el("div", `lane lane-${lane.suit}`);
    const aiCreature = state.ai.board[laneIndex];
    const playerCreature = state.player.board[laneIndex];

    laneEl.append(boardSlot(state, view, "ai", laneIndex, aiCreature, handlers));
    const label = el("div", "lane-label");
    label.append(document.createTextNode(`${SUITS[lane.suit].glyph} ${lane.name.toUpperCase()}`));
    label.append(el("small", "", lane.note));
    laneEl.append(label);
    laneEl.append(boardSlot(state, view, "player", laneIndex, playerCreature, handlers));
    container.append(laneEl);
  });
}

function boardSlot(state, view, who, laneIndex, creature, handlers) {
  if (!creature) {
    const slot = el("div", "slot", who === "player" ? "your lane" : "Sovereign's lane");
    const selectedDef = view.selectedHand !== null
      ? CARD_BY_ID.get(state.player.hand[view.selectedHand])
      : null;
    if (who === "player" && selectedDef && !selectedDef.spell && state.turn === "player") {
      slot.classList.add("playable");
      slot.textContent = `summon here (${"QWE"[laneIndex]})`;
      slot.addEventListener("click", () => handlers.onLane(laneIndex));
    }
    return slot;
  }
  const card = cardElement(creature.cardId, {
    board: true,
    creature,
    attack: effectiveAttack(state, who, laneIndex),
  });
  card.dataset.who = who;
  card.dataset.lane = String(laneIndex);
  const def = CARD_BY_ID.get(creature.cardId);
  card.setAttribute("aria-label",
    `${who === "player" ? "Your" : "Sovereign's"} ${def.name}, attack ${effectiveAttack(state, who, laneIndex)}, health ${creature.hp}${creature.wardUp ? ", ward up" : ""}. ${def.text}`);
  if (creature.justPlayed && view.animateSummons) card.classList.add("slam-in");
  if (who === "player" && creature.ready && state.turn === "player" && state.phase === "playing") {
    card.classList.add("ready");
    card.title = "Ready — click, then choose a target";
  }
  if (who === "player" && !creature.ready) card.classList.add("exhausted");
  if (who === "player" && view.selectedAttacker === laneIndex) card.classList.add("attacker-selected");
  if (who === "ai" && view.selectedAttacker !== null && view.legalTargetLanes.has(laneIndex)) {
    card.classList.add("targetable");
    card.title = "Attack this creature";
  }
  card.addEventListener("click", () => handlers.onBoardCard(who, laneIndex));
  return card;
}

function renderHeroes(state, view, els) {
  els.lifeAi.textContent = `♥ ${Math.max(0, state.ai.life)}`;
  els.lifePlayer.textContent = `♥ ${Math.max(0, state.player.life)}`;
  els.deckAi.textContent = `Deck ${state.ai.deck.length}`;
  els.handAi.textContent = `Hand ${state.ai.hand.length}`;
  els.deckPlayer.textContent = `Deck ${state.player.deck.length}`;
  els.scorePlayer.textContent = `Wins ${view.wins} · Losses ${view.losses}`;
  els.lifeBarAi.style.width = `${Math.max(0, (state.ai.life / state.ai.maxLife) * 100)}%`;
  els.lifeBarPlayer.style.width = `${Math.max(0, (state.player.life / state.player.maxLife) * 100)}%`;
  const threat = threatOf(state, "ai");
  els.threatAi.textContent = threat > 0
    ? `⚔ Threatens ${threat} next turn${threat >= state.player.life ? " — lethal!" : ""}`
    : "No creatures threaten you yet";
  els.heroAi.classList.toggle(
    "targetable",
    view.selectedAttacker !== null && view.canHitKeeper,
  );
}

function renderEnergy(state, els) {
  els.energyText.textContent = `${state.player.energy} / ${state.player.maxEnergy}`;
  els.energyPips.replaceChildren();
  for (let i = 0; i < Math.max(state.player.maxEnergy, 3); i++) {
    els.energyPips.append(el("div", `pip${i < state.player.energy ? " full" : ""}`));
  }
}

function renderSynergies(state, els) {
  els.synergyList.replaceChildren();
  for (const [suitId, suit] of Object.entries(SUITS)) {
    const mine = state.player.board.filter((c) => c && CARD_BY_ID.get(c.cardId).suit === suitId).length;
    const theirs = state.ai.board.filter((c) => c && CARD_BY_ID.get(c.cardId).suit === suitId).length;
    const item = el("li", suitBannerUp(state.player, suitId) ? "banner-on" : "banner-off");
    item.textContent = `${suit.glyph} ${suit.label}: you ${mine}/2${suitBannerUp(state.player, suitId) ? " — banner up, +1 ⚔" : ""}${theirs >= 2 ? " · Sovereign's banner up" : ""}`;
    els.synergyList.append(item);
  }
}

function renderLog(state, els) {
  els.battleLog.replaceChildren();
  for (const line of state.log.slice(0, 8)) els.battleLog.append(el("li", "", line));
}

export function renderDuel(state, view, els, handlers) {
  els.turnBanner.textContent = state.phase === "won"
    ? "Victory — the dawn holds"
    : state.phase === "lost"
      ? "Defeat — the tide takes the shore"
      : state.turn === "player"
        ? `Round ${state.round} · Your turn`
        : `Round ${state.round} · The Sovereign moves…`;
  els.promptBar.textContent = view.prompt;
  els.endTurn.disabled = state.turn !== "player" || state.phase !== "playing" || view.busy;
  renderAiHand(state, els.aiHand);
  renderPlayerHand(state, view, els.playerHand, handlers);
  renderLanes(state, view, els.lanes, handlers);
  renderHeroes(state, view, els);
  renderEnergy(state, els);
  renderSynergies(state, els);
  renderLog(state, els);
}

export function renderTitleFan(container) {
  container.replaceChildren();
  const showcase = ["ember-roc", "pearl-oracle", "starforge-titan", "thorn-bear", "eclipse-dancer"];
  showcase.forEach((cardId, index) => {
    const card = cardElement(cardId);
    const spread = index / (showcase.length - 1) - 0.5;
    card.style.transform = `rotate(${spread * 22}deg) translateY(${Math.abs(spread) * 30}px)`;
    container.append(card);
  });
}

// Floating combat numbers over a board element, for hits, heals and wards.
export function floatOver(element, text, kind = "") {
  if (!element) return;
  const rect = element.getBoundingClientRect();
  const node = el("div", `float-num ${kind}`, text);
  node.style.left = `${rect.left + rect.width / 2}px`;
  node.style.top = `${rect.top + rect.height / 2}px`;
  document.getElementById("float-layer").append(node);
  setTimeout(() => node.remove(), 1100);
}
