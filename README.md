# Бумажные башни (Paper Towers)

A World War One tower defense game for up to four friends, as a race or as co-op on one map. Plain HTML, CSS and JavaScript with no build step, so Vercel can serve the folder as it is.

| File | What it does |
|---|---|
| `maps.js` | The fifty maps, chapters and the special map rules |
| `sim.js` | Rules: modes, towers, enemies, waves |
| `draw.js` | All the art, drawn in code |
| `main.js` | Input, menus, practice bots, the frame loop |
| `style.css` | How the interface looks: type, colors, panels, every screen size |
| `net.js` | Rooms: lobby, live boards, raids |
| `coop.js` | Co-op: keeps one shared battle in step on every device |
| `config.js` | Where online play connects |

## Online play

`config.js` holds the Supabase Project URL and publishable key. Both are safe to publish. Never put a secret key there. The game only uses Realtime broadcast, so the project needs no tables.
