# ember-and-tide-card-duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/jinjiangguo4-cpu/ember-and-tide-card-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/jinjiangguo4-cpu/ember-and-tide-card-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Ember & Tide is an original lane card duel for the browser: summon ember, tide, grove and star creatures to three lanes, raise suit banners for +1 attack, time your spells, and bring the Moth Sovereign from 24 life to zero before your own lantern goes out. It has three difficulties, a readable AI whose threat is shown every turn, keyboard and mouse play, synthesised WebAudio sounds, and no network requests or external assets — every card is drawn with CSS and glyphs.

## How to play

Click a card in your hand, then click a glowing lane to summon it (spells resolve at once). Click a ready creature — it glows green — then click an enemy creature or the Sovereign to attack; Guard creatures must be attacked first. Two allies of one suit raise its banner (+1 attack each), and a creature on its home lane hits for +1 (star is wild). Energy refills each round and grows from 3 to 8. Keys: 1–7 pick a card, Q/W/E choose a lane, Enter ends the turn, H opens help, M mutes. Add `?seed=N` to the URL to replay the same shuffle.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=jr5h1znv&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
