const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
  transports: ["websocket", "polling"]
});

const rooms = new Map();
const MAX_PLAYERS = 30;

function roomList() {
  return [...rooms.values()].map(room => ({
    id: room.id,
    name: room.name,
    players: room.players.size,
    maxPlayers: MAX_PLAYERS
  }));
}

function updateRooms() {
  io.emit("room_list", roomList());
}

app.get("/", (req, res) => {
  res.json({
    game: "RXZ DRAG",
    server: "ONLINE",
    multiplayer: "READY",
    maxPlayers: MAX_PLAYERS,
    rooms: rooms.size
  });
});

app.get("/rooms", (req, res) => {
  res.json(roomList());
});

io.on("connection", socket => {
  socket.emit("connected", {
    message: "RXZ DRAG SERVER ONLINE"
  });

  socket.emit("room_list", roomList());

  socket.on("create_room", data => {
    if (socket.data.roomId) return;

    const id = Math.random().toString(36).slice(2, 8).toUpperCase();

    const room = {
      id,
      name: String(data?.name || "RXZ Room").slice(0, 24),
      players: new Map()
    };

    rooms.set(id, room);
    joinRoom(socket, room, data?.playerName);
  });

  socket.on("join_room", data => {
    if (socket.data.roomId) return;

    const room = rooms.get(String(data?.roomId || "").toUpperCase());

    if (!room) {
      socket.emit("room_error", "Room tidak dijumpai.");
      return;
    }

    if (room.players.size >= MAX_PLAYERS) {
      socket.emit("room_error", "Room sudah penuh 30/30.");
      return;
    }

    joinRoom(socket, room, data?.playerName);
  });

  socket.on("input", data => {
    const id = socket.data.roomId;
    if (!id) return;

    const room = rooms.get(id);
    if (!room) return;

    const player = room.players.get(socket.id);
    if (!player) return;

    const number = value =>
      Number.isFinite(Number(value)) ? Number(value) : 0;

    player.x = number(data?.x);
    player.y = number(data?.y);
    player.z = number(data?.z);
    player.rotation = number(data?.rotation);
    player.speed = Math.max(0, Math.min(500, number(data?.speed)));

    socket.to(id).emit("player_moved", {
      id: socket.id,
      ...player
    });
  });

  socket.on("leave_room", () => leaveRoom(socket));

  socket.on("disconnect", () => leaveRoom(socket));
});

function joinRoom(socket, room, playerName) {
  const player = {
    name: String(playerName || "Rider").slice(0, 20),
    x: 0,
    y: 0,
    z: 0,
    rotation: 0,
    speed: 0
  };

  room.players.set(socket.id, player);
  socket.data.roomId = room.id;
  socket.join(room.id);

  socket.emit("joined_room", {
    roomId: room.id,
    players: [...room.players.entries()].map(([id, p]) => ({
      id,
      ...p
    }))
  });

  socket.to(room.id).emit("player_joined", {
    id: socket.id,
    ...player
  });

  updateRooms();
}

function leaveRoom(socket) {
  const id = socket.data.roomId;
  if (!id) return;

  const room = rooms.get(id);
  socket.data.roomId = null;

  if (!room) return;

  room.players.delete(socket.id);
  socket.to(id).emit("player_left", socket.id);
  socket.leave(id);

  if (room.players.size === 0) {
    rooms.delete(id);
  }

  updateRooms();
}

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log("RXZ DRAG ONLINE on port " + PORT);
});
