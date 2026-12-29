# Бумажные башни (Paper Towers)

A World War One tower defense game for up to four friends: a race, co-op on one map, or taking turns on one device. Plain HTML, CSS and JavaScript with no build step, so Vercel can serve the folder as it is.

| File | What it does |
|---|---|
| `maps.js` | The fifty maps, chapters and the special map rules |
| `sim.js` | Rules: modes, towers, enemies, waves |
| `draw.js` | The simple 2D map, and the small pictures in the menus |
| `scene.js` | The 3D battle: loading, graphics setting, falling back to 2D |
| `art/` | The 3D battle itself: land, figures, towers, effects, labels |
| `lib/three.js` | The 3D library ([three.js](https://threejs.org), MIT) |
| `main.js` | Input, menus, practice bots, taking turns, the frame loop |
| `style.css` | How the interface looks: type, colors, panels, every screen size |
| `net.js` | Rooms: lobby, live boards, raids |
| `coop.js` | Co-op: keeps one shared battle in step on every device |
| `config.js` | Where online play connects |

## Graphics

Battles are drawn in 3D where the browser and the device can do it. The files in `art/` are loaded after the campaign screen is up, in the order listed in `index.html`; a new file needs one line there. The setting behind the picture button offers Automatic, High, Medium, Low and Simple 2D. Automatic measures real frame times and lowers the detail step by step. If 3D is missing, fails or stays too slow, the battle goes on in 2D. The rules in `sim.js` never depend on how a battle is drawn.

`demo/` is a separate page that shows one staged battle.

## Players

Ivan, Alex and Nikolai each have their own progress, which follows them to any device. `accounts.js` keeps results on the device and merges them with Supabase, always keeping the better result. The table is made once by running `accounts.sql` in the Supabase SQL Editor. There are no passwords: anyone with the link can pick a name. Max is for testing: alone, he has every battle, tower and upgrade, and his results stay on the device.

## What the campaign unlocks

Each campaign battle sets what can be built, for everybody and also in co-op: battles 1 to 8 bring one new tower each, battle 5 brings level 3, battles 10 to 17 the final forms of one tower at a time, and battles 19 and 27 the second and third ability rank. The list is at `ISSUE` in `sim.js`. All other modes have everything from the start.

## Online play

`config.js` holds the Supabase Project URL and publishable key. Both are safe to publish. Never put a secret key there. The game only uses Realtime broadcast, so the project needs no tables.
