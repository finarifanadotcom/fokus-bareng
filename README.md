# FokusBareng

A cozy multiplayer pomodoro. Pick a themed room, keep your tab open for 25
minutes, and grow a shared plant with whoever else is in there. Switch tabs
or close the window mid-round, and the plant wilts for the whole room — not
just you.

No accounts. A "session" is just a browser tab. Nicknames are random on
arrival and editable any time.

## What's inside

```
fokusbareng/
├─ server.js              Express + Socket.io, all room state in memory
├─ package.json
└─ public/
   ├─ index.html           Lobby — room list, nickname pill, help widget
   ├─ room.html             Room — timer, plant, participants, break chat
   ├─ css/
   │  ├─ style.css          Shared tokens + lobby styles
   │  └─ room.css           Room-only styles
   ├─ js/
   │  ├─ lobby.js           Lobby socket wiring
   │  ├─ room.js            Room socket wiring, timer, ambience, tab-focus rules
   │  └─ chatbot.js         "Sprout" — plain keyword-matching FAQ helper
   └─ assets/svg/           Mascot, plant growth stages, wilted state, emotes
```

Three files handle three different things on purpose: `server.js` owns the
truth (timers, plant health, who's in a room), the HTML files are just
structure, and each `.js`/`.css` pair is scoped to one page. Nothing here is
a single dropped-in HTML blob.

## Running it locally

```bash
npm install
npm start
```

Then open `http://localhost:3000`. Open a second private/incognito window
to see the multiplayer behavior — join the same room, start a focus round,
then switch tabs in one window and watch the plant wilt in both.

## How the core mechanic works

- Each room (`Warm Cafe`, `Rain on the Greenhouse`, `Midnight Library`) is a
  fixed entry in `ROOM_DEFS` inside `server.js`. Add a room by adding one
  object there — no schema migration, it's all in memory.
- A round is 25 minutes focus / 5 minutes break, looping automatically once
  someone clicks **Start a focus round**.
- The browser's [Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API)
  fires `tab-hidden` / `tab-visible` events to the server. If a tab stays
  hidden for more than 5 seconds during a focus round, the server wilts the
  room's plant and tells everyone who caused it.
- Plant growth stage is derived server-side from elapsed focus time, so
  latecomers and everyone else always see the same state — there's no
  per-user plant.
- Leaving the room outright (closing the tab, navigating away) wilts the
  plant too, same as switching tabs. Disconnecting doesn't get a free pass.

## Anonymous session vs. Google login

> Note: the appreciation popup now fires every 5 focused minutes (was 10),
> and the ambient sound is a per-room synthesized texture — see below.

Right now identity is just `socket.data.nickname`, randomly generated per
connection and editable via the pill in the top bar. That's deliberate —
zero setup friction.

If you want to add a real one-click Google login on top (so a returning
person keeps the same nickname without retyping it), the shape to wire in
is:

1. Add `passport` + `passport-google-oauth20` (or any OAuth library) to
   `server.js`, with a `/auth/google` and `/auth/google/callback` route.
2. On successful login, store the verified display name in the session
   (e.g. `express-session` + a cookie) instead of generating a random one.
3. On socket connection, read that session cookie (Socket.io supports
   sharing Express session middleware) and set `socket.data.nickname` from
   it instead of `randomNickname()`.

No other part of the app needs to change — the room logic only ever reads
`socket.data.nickname`, it doesn't care where that string came from.

## Background music

`room.js` plays a short looping melody per room — plain notes, each with
its own quick attack/decay, no sustained tone underneath. That was a
deliberate fix: an earlier version used a continuous two-oscillator pad,
which read as a background "hum" rather than music. Now there's nothing
sustaining between notes, so it reads as a tune instead of a drone.

- **Warm Cafe** — a warm, unhurried major-key loop, like a music box.
- **Rain on the Greenhouse** — a softer loop plus filtered noise for rain.
- **Midnight Library** — a sparse, minimal loop plus an occasional soft page-turn.

Nothing here is a licensed audio file — it's all synthesized live with the
Web Audio API, so there's nothing to host or credit. The `AudioContext` is
created (and explicitly `.resume()`-d) inside the sound-toggle button's
click handler, since browsers require a real user gesture before they'll
let audio play.

If you'd rather use real recorded music instead of the generated loop,
swap `startAmbience()` / `stopAmbience()` in `public/js/room.js` for a
simple `<audio>` element pointing at a royalty-free track you have the
rights to use (Pixabay Music and the YouTube Audio Library both have
free, attribution-optional ambient tracks) — save it under
`public/assets/audio/` and add one folder per room if you want the music
to change with the theme.

## The "Sprout" helper

The floating helper in the bottom-right corner (`public/js/chatbot.js`) is
a plain keyword-matching lookup table, not a model call — it's honest about
that if you ask it directly. Add more entries to the `FAQ` array to teach
it new answers; no backend wiring needed since it runs entirely in the
browser.

## Deploying for free — Render

As of mid-2026, Render is the most straightforward option that's actually
free with no credit card required and supports the WebSocket connections
this app needs (Railway and Fly.io both dropped their no-card free tiers).
One limitation: a free Render web service goes to sleep after 15 minutes
with no visitors, and waking back up takes 30-60 seconds for the first
person who shows up — fine for a personal project or something you're
sharing with a few people, less fine for something with constant traffic.

**1. Put the project on GitHub**

- Create a free account at [github.com](https://github.com) if you don't
  have one.
- Install [GitHub Desktop](https://desktop.github.com) — the easiest path
  if you don't already use git from a terminal.
- In GitHub Desktop: **File → Add Local Repository**, point it at the
  `fokusbareng` folder.
- If it says the folder isn't a repository yet, click **create a
  repository** — GitHub Desktop will initialize one using the `.gitignore`
  already included here (so `node_modules` never gets uploaded).
- Click **Publish repository** in the top bar. Public or private both
  work for what comes next.

**2. Create the Render web service**

- Sign up at [render.com](https://render.com) — you can sign up directly
  with your GitHub account, no credit card needed for the free tier.
- Click **New +** → **Web Service**.
- Connect your GitHub account if prompted, then select the `fokusbareng`
  repository.
- Fill in:
  - **Name**: anything, e.g. `fokusbareng`
  - **Region**: pick whichever is closest to your users
  - **Branch**: `main`
  - **Build Command**: `npm install`
  - **Start Command**: `npm start`
  - **Instance Type**: **Free**
- Click **Create Web Service**.

Render will install dependencies and start the server. First deploy takes
a few minutes — watch the build log in the dashboard. Once it says
"Live", you'll get a public URL like `https://fokusbareng.onrender.com` —
that's the link to share.

**3. After that**

- Any time you push a change to the GitHub repo (via GitHub Desktop:
  Commit → Push), Render redeploys automatically.
- If the free tier's sleep behavior becomes annoying, Render's cheapest
  paid tier removes it — worth it only once you have real regular
  visitors.

## Notes on the visuals

Every illustration (mascot, plant growth stages, wilted plant, and the six
break-time reactions) is a hand-authored SVG in `public/assets/svg/`, not a
generated image or a stock icon set — colored via `currentColor` so each
room's accent tints the plant automatically. The six reaction icons
(sprout, coffee cup, spark, leaf-heart, candle, rain) stand in for emoji on
purpose, so the room keeps its own visual voice instead of borrowing the
OS's default emoji set.
