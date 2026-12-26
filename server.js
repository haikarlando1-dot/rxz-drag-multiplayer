const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

const rooms = new Map();
const MAX_PLAYERS = 30;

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
  res.json([...rooms.values()].map(r => ({
    id: r.id,
    name: r.name,
    players: r.players.size,
    maxPlayers: MAX_PLAYERS
  })));
});

io.on("connection", socket => {
  socket.emit("connected", "RXZ DRAG ONLINE");
  socket.emit("room_list", getRooms());

    socket.on("request_rooms", () => {
    socket.emit("room_list", getRooms());
  });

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
      socket.emit("room_error", "Room tak dijumpai");
      return;
    }

    if (room.players.size >= MAX_PLAYERS) {
      socket.emit("room_error", "Room penuh 30/30");
      return;
    }

    joinRoom(socket, room, data?.playerName);
  });

  socket.on("input", data => {
    const room = rooms.get(socket.data.roomId);
    if (!room) return;

    const p = room.players.get(socket.id);
    if (!p) return;

    p.x = Number(data?.x) || 0;
    p.y = Number(data?.y) || 0;
    p.z = Number(data?.z) || 0;
    p.rotation = Number(data?.rotation) || 0;
    p.speed = Math.max(0, Math.min(500, Number(data?.speed) || 0));

    socket.to(room.id).emit("player_moved", {
      id: socket.id,
      ...p
    });
  });

  socket.on("leave_room", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

function getRooms() {
  return [...rooms.values()].map(r => ({
    id: r.id,
    name: r.name,
    players: r.players.size,
    maxPlayers: MAX_PLAYERS
  }));
}

function joinRoom(socket, room, name) {
  const player = {
    name: String(name || "Rider").slice(0, 20),
    x: 0, y: 0, z: 0, rotation: 0, speed: 0
  };

  room.players.set(socket.id, player);
  socket.data.roomId = room.id;
  socket.join(room.id);

  socket.emit("joined_room", {
    roomId: room.id,
    players: [...room.players.entries()].map(([id, p]) => ({
      id, ...p
    }))
  });

  socket.to(room.id).emit("player_joined", {
    id: socket.id,
    ...player
  });

  io.emit("room_list", getRooms());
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

  if (room.players.size === 0) rooms.delete(id);

  io.emit("room_list", getRooms());
}

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log("RXZ DRAG server running on " + PORT);
});
