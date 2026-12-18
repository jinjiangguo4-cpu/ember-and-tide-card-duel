// A tiny seeded random source, so a duel (and every screenshot) can be replayed
// exactly: the same seed always shuffles the same decks in the same order.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return {
    next() {
      // mulberry32: small, fast, good enough for shuffling a card deck.
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(maxExclusive) {
      return Math.floor(this.next() * maxExclusive);
    },
    pick(items) {
      return items[this.int(items.length)];
    },
    shuffle(items) {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = this.int(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

// A duel link may carry ?seed=N to replay the same shuffle; without one,
// each visit deals a fresh duel.
export function seedFromUrl(search) {
  const params = new URLSearchParams(search);
  const raw = Number.parseInt(params.get("seed") ?? "", 10);
  if (Number.isFinite(raw) && raw > 0) return raw;
  return Math.floor(Math.random() * 900000) + 1000;
}
