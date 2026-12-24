# Бумажные башни (Paper Towers)

A World War One tower defense race for up to four friends. Plain HTML, CSS and JavaScript with no build step, so Vercel can serve the folder as it is.

| File | What it does |
|---|---|
| `sim.js` | Rules: maps, modes, towers, enemies, waves |
| `draw.js` | All the art, drawn in code |
| `main.js` | Input, menus, practice bots, the frame loop |
| `net.js` | Rooms: lobby, live boards, raids |
| `config.js` | Where online play connects |

## Online play

`config.js` holds the Supabase Project URL and publishable key. Both are safe to publish. Never put a secret key there. The game only uses Realtime broadcast, so the project needs no tables.
