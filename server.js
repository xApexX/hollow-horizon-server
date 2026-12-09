'use strict';
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 4;
const rooms = new Map();
const clients = new Map();

const server = http.createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ name: 'Hollow Horizon multiplayer', status: 'online', rooms: rooms.size }));
    return;
  }
  res.writeHead(404); res.end('Not found');
});
const wss = new WebSocketServer({ server, maxPayload: 4096 });

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function snapshot(room, excludeId = null) {
  return [...room.players.values()].filter(p => p.id !== excludeId).map(p => ({ peer: p.id, name: p.name, host: p.id === room.hostId, presence: p.presence || {} }));
}
function broadcast(room, data, except = null) {
  for (const p of room.players.values()) if (p.ws !== except) send(p.ws, data);
}
function publishPeers(room) { broadcast(room, { type: 'peers', peers: snapshot(room) }); }
function removePlayer(ws) {
  const c = clients.get(ws); if (!c) return;
  clients.delete(ws);
  const room = rooms.get(c.roomCode); if (!room) return;
  room.players.delete(c.id);
  broadcast(room, { type: 'left', peer: c.id });
  if (room.players.size === 0) rooms.delete(c.roomCode);
  else {
    if (room.hostId === c.id) {
      room.hostId = room.players.keys().next().value;
      const newHost = room.players.get(room.hostId); if (newHost) send(newHost.ws, { type: 'host' });
    }
    publishPeers(room);
  }
}

wss.on('connection', ws => {
  ws.on('message', raw => {
    let msg; try { msg = JSON.parse(raw.toString()); } catch { send(ws, { type: 'error', message: 'Invalid message.' }); return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      if (clients.has(ws)) { send(ws, { type: 'error', message: 'Already joined a room.' }); return; }
      const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (code.length !== 6) { send(ws, { type: 'error', message: 'Invite code must be 6 characters.' }); return; }
      let room = rooms.get(code);
      if (!room) { room = { code, hostId: null, started: false, players: new Map() }; rooms.set(code, room); }
      if (room.started) { send(ws, { type: 'error', message: 'This game has already started.' }); return; }
      if (room.players.size >= MAX_PLAYERS) { send(ws, { type: 'error', message: 'This lobby is full (4 players maximum).' }); return; }
      const id = randomUUID();
      const player = { id, ws, name: String(msg.name || 'Survivor').replace(/[^\w -]/g, '').slice(0, 14) || 'Survivor', presence: { name: String(msg.name || 'Survivor').slice(0,14), inGame: false } };
      room.players.set(id, player); if (!room.hostId) room.hostId = id;
      clients.set(ws, { id, roomCode: code });
      send(ws, { type: 'joined', id, host: room.hostId === id, started: room.started, peers: snapshot(room, id) });
      publishPeers(room);
      return;
    }

    const c = clients.get(ws); if (!c) { send(ws, { type: 'error', message: 'Join a lobby first.' }); return; }
    const room = rooms.get(c.roomCode); if (!room) { send(ws, { type: 'error', message: 'Lobby no longer exists.' }); return; }
    const player = room.players.get(c.id); if (!player) return;

    if (msg.type === 'presence') {
      const d = msg.presence && typeof msg.presence === 'object' ? msg.presence : {};
      const safe = { name: player.name, host: room.hostId === player.id, inGame: room.started };
      if (Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.z)) {
        safe.x = Math.max(-10000, Math.min(10000, d.x)); safe.y = Math.max(-1000, Math.min(10000, d.y)); safe.z = Math.max(-10000, Math.min(10000, d.z));
      }
      if (Number.isFinite(d.yaw)) safe.yaw = d.yaw;
      if (typeof d.dead === 'boolean') safe.dead = d.dead;
      player.presence = safe;
      broadcast(room, { type: 'presence', peer: player.id, presence: safe }, ws);
      return;
    }
    if (msg.type === 'start') {
      if (room.hostId !== player.id) { send(ws, { type: 'error', message: 'Only the host can start the game.' }); return; }
      if (room.started) return;
      room.started = true;
      for (const p of room.players.values()) p.presence = { ...(p.presence || {}), host: p.id === room.hostId, inGame: true };
      broadcast(room, { type: 'started' }); publishPeers(room);
      return;
    }
    if (msg.type === 'leave') { removePlayer(ws); return; }
  });
  ws.on('close', () => removePlayer(ws));
  ws.on('error', () => removePlayer(ws));
});

server.listen(PORT, '0.0.0.0', () => console.log(`Hollow Horizon multiplayer listening on ${PORT}`));
