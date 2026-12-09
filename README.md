# Hollow Horizon multiplayer server

This is a small WebSocket lobby/presence server for the Hollow Horizon HTML game.
It supports private 6-character room codes, up to four connected players, host-only start, player presence and movement relay.

## Deploy on Render

1. Push this folder's contents to a GitHub repository (for example `hollow-horizon-server`).
2. In Render, create **New + → Web Service**, connect that repository.
3. Runtime: **Node**. Build command: `npm install`. Start command: `npm start`.
4. Deploy. Render will provide an HTTPS URL such as `https://hollow-horizon-server.onrender.com`.
5. In the game lobby, paste the matching WebSocket URL into **SERVER ADDRESS**: change `https://` to `wss://`, e.g. `wss://hollow-horizon-server.onrender.com`.
6. Create a private lobby, share the six-character code, and have friends open the same game file/site and join.

The server exposes `/health` for a basic status check.

## Important scope

This server currently synchronizes lobby membership, start signal, player names, and player position/yaw. It does **not** yet make enemies, enemy health/AI, inventory, damage, quests, or world state authoritative/shared. Those are further gameplay networking tasks; do not advertise those as synchronized yet.
