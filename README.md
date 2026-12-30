# Synthline

Unofficial synthesis guides for **Dragon Quest Monsters: The Withered World**.

Scout. Synth. Repeat.

Live site: [https://maaaaaarrk.github.io/DQM4/](https://maaaaaarrk.github.io/DQM4/)

Dragon Quest and Dragon Quest Monsters are trademarks of Square Enix. Synthline is an unofficial fan database and is not affiliated with or endorsed by Square Enix.

English names are from [MetalKid Databases](https://github.com/MetalKid/Databases). Monster numbers are from MetalKid's [Monsterpedia](https://dev.metalkid.info/DQM4/Monsterpedia). They match the game's own library numbers for the monsters the game file still numbers, which it counts from 0.

## Guides

- **How do I get this monster** walks the pedigree back to a monster you can scout.
- **What can I build from this monster** locks a monster you have and climbs the syntheses you choose.
- **Monster list** filters the roster by rank, family, and scoutable or synthesis-only.
- **Monster details** shows caps, traits, skill, drops, growth, resistances, and habitat.
- **Skills** lists each skill, its talent-point costs, and the traits and abilities it teaches.
- **Personalities** shows how each personality raises or lowers growth.
- **Accessories** lists each accessory, its upgrade bonuses, where to find it, and the traits the Accessory Workshop can add.
- **Team planner** holds four main slots and four reserve slots. A large monster fills two slots. The lineup stays in this browser. A share link carries only the party. Campaign mode follows the furthest area reached and has the scout timeline. Endgame mode assumes the Mole Hole can hand over any discovered monster: it drops the areas and the timeline, and trees open on the monster and its parents, one more generation per step.
- **Joint battle** gives, for each boss family, the large Attacker with the matching Über bane (Dragon offers Soy Soldier or the sturdier Tyrannoceratops) and the three best supports from the battle simulator next to Archeagle Michelos, the popular pick. Pick one or more supports to compare full builds, accessory traits included, with each team's damage and HP lost, and open any of them in the team planner. Farming Battles, the second tab, has the one-shot team: three small supports that fill the shared MP gauge and buff for Team Bonus, and a small Magic Burst monster that moves last, with the top 10 supports. The burster defaults to Universal (no bane); pick a boss family to give it that family's bane twice.
- **Four-way synthesis** lists every monster with a four-grandparent recipe, easiest first by the fewest syntheses from scratch. Each one links to How to get, and the made marks stay in this browser with a reset.
- **Maps** opens each field, dungeon, and town map.

## Develop

Requires Node 24.

```bash
npm install
npm run dev
```

The dev server is [http://localhost:8080](http://localhost:8080).

```bash
npm run typecheck
npm run build
```

A push to `main` builds the static site and publishes it with GitHub Pages. That build sets `VITE_BASE_PATH=/DQM4/`.

The app is a static client over the JSON in `src/data/dqm4/`. The team planner is stored in the browser.
