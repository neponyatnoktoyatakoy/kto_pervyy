const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));

const rooms = new Map();
const makeCode = () => {
  let code;
  do { code = crypto.randomBytes(3).toString("hex").toUpperCase(); }
  while (rooms.has(code));
  return code;
};

function publicState(room) {
  return {
    code: room.code,
    round: room.round,
    winner: room.winner,
    active: room.active,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, isAdmin: p.isAdmin,
      score: p.score, pressed: p.pressed
    }))
  };
}
function broadcast(room) {
  io.to(room.code).emit("state", publicState(room));
}
function leaveRoom(socket) {
  const code = socket.data.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(code);
  socket.data.roomCode = null;
  if (room.players.size === 0) rooms.delete(code);
  else {
    // If the administrator disconnects, transfer control to the earliest remaining player.
    if (![...room.players.values()].some(p => p.isAdmin)) {
      const next = room.players.values().next().value;
      if (next) next.isAdmin = true;
    }
    broadcast(room);
  }
}

io.on("connection", socket => {
  socket.on("createRoom", ({ name }, cb) => {
    leaveRoom(socket);
    const cleanName = String(name || "").trim().slice(0, 20);
    if (!cleanName) return cb?.({ ok: false, error: "Введите имя." });
    const code = makeCode();
    const room = { code, round: 1, winner: null, active: false, players: new Map() };
    room.players.set(socket.id, { id: socket.id, name: cleanName, isAdmin: true, score: 0, pressed: false });
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    cb?.({ ok: true, code, state: publicState(room) });
  });

  socket.on("joinRoom", ({ code, name }, cb) => {
    leaveRoom(socket);
    const cleanCode = String(code || "").trim().toUpperCase();
    const cleanName = String(name || "").trim().slice(0, 20);
    const room = rooms.get(cleanCode);
    if (!cleanName) return cb?.({ ok: false, error: "Введите имя." });
    if (!room) return cb?.({ ok: false, error: "Комната не найдена. Проверьте код." });
    if (room.players.size >= 5) return cb?.({ ok: false, error: "В комнате уже 5 человек." });
    if ([...room.players.values()].some(p => p.name.toLowerCase() === cleanName.toLowerCase()))
      return cb?.({ ok: false, error: "Это имя уже занято." });
    room.players.set(socket.id, { id: socket.id, name: cleanName, isAdmin: false, score: 0, pressed: false });
    socket.join(cleanCode);
    socket.data.roomCode = cleanCode;
    cb?.({ ok: true, code: cleanCode, state: publicState(room) });
    broadcast(room);
  });

  socket.on("press", cb => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!room || !player) return cb?.({ ok: false, error: "Вы не в комнате." });
    if (player.isAdmin) return cb?.({ ok: false, error: "Администратор не участвует в нажатии." });
    if (!room.active || room.winner || player.pressed) return cb?.({ ok: false, error: "Раунд ещё не открыт или уже завершён." });
    player.pressed = true;
    room.winner = player.id;
    room.active = false;
    player.score += 1;
    broadcast(room);
    cb?.({ ok: true });
  });

  socket.on("newRound", cb => {
    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.get(socket.id);
    if (!room || !player?.isAdmin) return cb?.({ ok: false, error: "Только администратор может начать новый раунд." });
    room.round += 1;
    room.winner = null;
    room.active = true;
    for (const p of room.players.values()) p.pressed = false;
    broadcast(room);
    cb?.({ ok: true });
  });

  socket.on("disconnect", () => leaveRoom(socket));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Игра запущена: http://localhost:${PORT}`);
});