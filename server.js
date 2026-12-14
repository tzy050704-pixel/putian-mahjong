/**
 * 莆田萌萌麻将 - 增强版 PVP WebSocket 联机服务端 (Node.js)
 * 核心特性：
 * - 6位房间号建房 / 进房 / 断线重连（按 playerId 恢复原座位）
 * - 2~4人灵活开局（空位由房主端自动 AI 补齐）
 * - 防作弊手牌脱敏转发（每位玩家仅能收到自己的手牌，其余座位仅同步张数与副露）
 * - 心跳保活（ping/pong）与快捷语音弹幕同步
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const rooms = new Map(); // roomId -> { id, rules, players: [{ ws, seat, playerId, nickname, ready, online }] }

const server = http.createServer((req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0];
  const fileMap = {
    '/': ['www/index.html', 'text/html; charset=utf-8'],
    '/index.html': ['www/index.html', 'text/html; charset=utf-8'],
    '/manifest.json': ['www/manifest.json', 'application/manifest+json; charset=utf-8'],
    '/sw.js': ['www/sw.js', 'application/javascript; charset=utf-8'],
    '/icon-512.png': ['www/icon-512.png', 'image/png']
  };
  const hit = fileMap[cleanUrl];
  if (hit) {
    res.writeHead(200, { 'Content-Type': hit[1] });
    fs.createReadStream(path.join(__dirname, hit[0])).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not Found');
  }
});

const wss = new WebSocketServer({ server });

function genRoomCode() {
  let code;
  do { code = String(Math.floor(100000 + Math.random() * 900000)); } while (rooms.has(code));
  return code;
}

function publicPlayers(room) {
  return room.players.map(p => ({
    seat: p.seat,
    nickname: p.nickname,
    ready: p.ready,
    online: p.online
  }));
}

function broadcast(room, payload) {
  const raw = JSON.stringify(payload);
  room.players.forEach(p => {
    if (p.ws && p.ws.readyState === 1) p.ws.send(raw);
  });
}

function maskStateForSeat(state, seat) {
  return {
    ...state,
    players: (state.players || []).map(p => ({
      ...p,
      hand: (p.seat === seat || state.phase === 'ended') ? p.hand : []
    }))
  };
}

wss.on('connection', (ws) => {
  let currentRoom = null;
  let currentPlayer = null;

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { return; }

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong' }));
      return;
    }

    if (msg.type === 'create_room') {
      const roomId = genRoomCode();
      const player = {
        ws,
        seat: 0,
        playerId: msg.playerId || 'host',
        nickname: msg.nickname || '房主',
        ready: true,
        online: true
      };
      const room = { id: roomId, rules: msg.rules || {}, players: [player] };
      rooms.set(roomId, room);
      currentRoom = room;
      currentPlayer = player;
      ws.send(JSON.stringify({
        type: 'room_joined',
        roomId,
        seat: 0,
        players: publicPlayers(room)
      }));
    } else if (msg.type === 'join_room' || msg.type === 'rejoin_room') {
      const room = rooms.get(String(msg.roomId || '').trim());
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: '未找到该房间号' }));
        return;
      }
      // Check reconnect by playerId
      let existing = msg.playerId ? room.players.find(p => p.playerId === msg.playerId) : null;
      if (existing) {
        existing.ws = ws;
        existing.online = true;
        currentRoom = room;
        currentPlayer = existing;
        ws.send(JSON.stringify({
          type: 'room_joined',
          roomId: room.id,
          seat: existing.seat,
          players: publicPlayers(room)
        }));
        broadcast(room, { type: 'room_update', roomId: room.id, players: publicPlayers(room) });
        return;
      }
      if (room.players.length >= 4) {
        ws.send(JSON.stringify({ type: 'error', message: '房间已满（4/4）' }));
        return;
      }
      const usedSeats = new Set(room.players.map(p => p.seat));
      const freeSeat = [0, 1, 2, 3].find(s => !usedSeats.has(s));
      const player = {
        ws,
        seat: freeSeat,
        playerId: msg.playerId || ('p_' + Date.now()),
        nickname: msg.nickname || `玩家${freeSeat + 1}`,
        ready: false,
        online: true
      };
      room.players.push(player);
      currentRoom = room;
      currentPlayer = player;
      ws.send(JSON.stringify({
        type: 'room_joined',
        roomId: room.id,
        seat: freeSeat,
        players: publicPlayers(room)
      }));
      broadcast(room, { type: 'room_update', roomId: room.id, players: publicPlayers(room) });
    } else if (msg.type === 'toggle_ready' && currentRoom && currentPlayer) {
      currentPlayer.ready = Boolean(msg.ready);
      broadcast(currentRoom, { type: 'room_update', roomId: currentRoom.id, players: publicPlayers(currentRoom) });
    } else if (msg.type === 'start_game' && currentRoom && currentPlayer && currentPlayer.seat === 0) {
      broadcast(currentRoom, { type: 'game_start', roomId: currentRoom.id });
    } else if (msg.type === 'action' && currentRoom && currentPlayer) {
      // Forward non-host player actions to the room host (seat 0) for authoritative execution
      const host = currentRoom.players.find(p => p.seat === 0);
      if (host && host.ws && host.ws.readyState === 1) {
        host.ws.send(JSON.stringify({ ...msg, type: 'player_action', seat: currentPlayer.seat }));
      }
    } else if (msg.type === 'state_sync' && currentRoom && currentPlayer && currentPlayer.seat === 0 && msg.state) {
      // Send anti-cheat masked state to each other player
      currentRoom.players.forEach(p => {
        if (p.seat !== 0 && p.ws && p.ws.readyState === 1) {
          p.ws.send(JSON.stringify({
            type: 'state_sync',
            state: maskStateForSeat(msg.state, p.seat)
          }));
        }
      });
    } else if (msg.type === 'quick_chat' && currentRoom && currentPlayer) {
      broadcast(currentRoom, { type: 'quick_chat', seat: currentPlayer.seat, text: String(msg.text || '').slice(0, 24) });
    }
  });

  ws.on('close', () => {
    if (currentRoom && currentPlayer) {
      currentPlayer.online = false;
      currentPlayer.ws = null;
      const anyOnline = currentRoom.players.some(p => p.online);
      if (!anyOnline) {
        rooms.delete(currentRoom.id);
      } else {
        broadcast(currentRoom, { type: 'room_update', roomId: currentRoom.id, players: publicPlayers(currentRoom) });
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`莆田萌萌麻将 PVP 服务端已启动: http://localhost:${PORT}`);
});
