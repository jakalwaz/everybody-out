# Everybody Out

![Everybody Out](preview.jpg)

Draw a room, fill it with people, and see how long it takes to empty. Then let it find a faster layout.

Runs in the browser. Nothing is uploaded: a room lives in the page address, so copying the link shares it.

```
npm install
npm run build
npx serve site
```

- **Everybody out** (or Space) starts the crowd. Dark people walk freely, amber are slowed, red are stuck. The floor turns red where it gets dangerously tight.
- **People, Exit, Wall, Door, Table** draw on the room. **Move** drags things, or turns the view if you drag the floor.
- **Find a faster layout** tries hundreds of changes to loose furniture and side exits, then checks the best ones on crowds it has not seen. **Add an exit in the best place** does the same with one new 1 m exit.

## How far to trust it

This is for learning and comparing ideas, **not for deciding whether a real building is safe**. People here don't fall, help each other or turn back, and there is no smoke.

`npm test` checks that a 1 to 2 m door passes between 1.3 and 2.6 people a second for each metre, that someone alone walks at an ordinary pace, that every example room empties, and that nobody walks through a wall. For comparison, one lab study measured 1.9 and the SFPE fire safety handbook gives 1.3 ([source](https://arxiv.org/abs/1610.05909)). A calm crowd here comes out around 2, and a pushing one higher.

## Inside

- `src/crowd.js`: the people, based on the [collision-free speed model](https://arxiv.org/abs/1512.05597)
- `src/field.js`: the way out from every spot in the room
- `src/improve.js`, `src/finder.js`: the layout search, run in background workers
- `src/plan.js`: rooms, editing and links. `src/edit.js`, `src/view.js`, `src/curve.js`, `src/main.js`: the page

Made with [three.js](https://threejs.org) (MIT) and the Sofia Sans fonts (SIL Open Font License).
