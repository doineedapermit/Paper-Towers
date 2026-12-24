# Бумажные башни (Paper Towers)

A World War One tower defense race for up to four friends. Plain HTML, CSS and JavaScript with no build step, so Vercel can serve the folder as it is.

| File | What it does |
|---|---|
| `sim.js` | Rules: maps, modes, towers, enemies, waves |
| `draw.js` | All the art, drawn in code |
| `main.js` | Input, menus, practice bots, the frame loop |
| `net.js` | Rooms: lobby, live boards, raids |
| `config.js` | Where online play connects |

## Turning on online play

Without this step the game works solo against bots, and rooms only link tabs in one browser.

1. Create a Supabase project for this game. It needs no tables.
2. In Realtime Settings, check that Realtime and public access to channels are on.
3. Put the Project URL and the **publishable** key in `config.js`. Both are safe to publish. Never put a secret key there.
