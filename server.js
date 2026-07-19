// FokusBareng server
// Plain Express + Socket.io. All state lives in memory — restart clears it.
// No accounts, no database. A "session" is just a socket connection.

const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;

// ---- Room catalogue -------------------------------------------------
const ROOM_DEFS = [
  {
    id: "cafe",
    name: "Warm Cafe",
    tagline: "Clinking cups, low chatter, nowhere to be.",
    accent: "#e8a33d",
  },
  {
    id: "forest",
    name: "Rain on the Greenhouse",
    tagline: "Glass roof, soft rain, plants that don't judge you.",
    accent: "#6fa287",
  },
  {
    id: "library",
    name: "Midnight Library",
    tagline: "Page-turns only. The good kind of quiet.",
    accent: "#8d7ec8",
  },
];

const FOCUS_MS = 25 * 60 * 1000;
const BREAK_MS = 5 * 60 * 1000;
const WILT_GRACE_MS = 5000; // time a person has to come back before the plant wilts
const TICK_MS = 1000;
const MILESTONE_STEP_SEC = 5 * 60; // appreciation popup every 5 focused minutes

const NICKNAME_ADJ = ["Cozy", "Quiet", "Steady", "Sunlit", "Gentle", "Curious", "Unhurried", "Bright"];
const NICKNAME_NOUN = ["Fox", "Sparrow", "Otter", "Owl", "Deer", "Rabbit", "Badger", "Moth"];

function randomNickname() {
  const a = NICKNAME_ADJ[Math.floor(Math.random() * NICKNAME_ADJ.length)];
  const n = NICKNAME_NOUN[Math.floor(Math.random() * NICKNAME_NOUN.length)];
  return `${a} ${n}`;
}

// ---- Room state -------------------------------------------------------
// rooms[id] = {
//   participants: Map(socketId -> { nickname, distracted, hiddenAt }),
//   phase: 'idle' | 'focus' | 'break',
//   phaseEndsAt: number | null,
//   plantStage: 0..4,
//   wilted: boolean,
//   focusedSeconds: number,      // accumulated this focus cycle
//   milestoneMark: number,       // last milestone crossed (in seconds)
//   interval: Timeout | null,
// }
const rooms = {};
ROOM_DEFS.forEach((def) => {
  rooms[def.id] = {
    participants: new Map(),
    phase: "idle",
    phaseEndsAt: null,
    plantStage: 0,
    wilted: false,
    focusedSeconds: 0,
    milestoneMark: 0,
    interval: null,
  };
});

function roomSummary(room) {
  return {
    phase: room.phase,
    phaseEndsAt: room.phaseEndsAt,
    plantStage: room.plantStage,
    wilted: room.wilted,
    participants: Array.from(room.participants.values()).map((p) => ({
      nickname: p.nickname,
      distracted: p.distracted,
    })),
  };
}

function broadcastState(roomId) {
  io.to(roomId).emit("room-state", roomSummary(rooms[roomId]));
  io.to("lobby").emit(
    "lobby-update",
    ROOM_DEFS.map((def) => ({
      ...def,
      count: rooms[def.id].participants.size,
      phase: rooms[def.id].phase,
      plantStage: rooms[def.id].plantStage,
      wilted: rooms[def.id].wilted,
    }))
  );
}

function startFocus(roomId) {
  const room = rooms[roomId];
  room.phase = "focus";
  room.phaseEndsAt = Date.now() + FOCUS_MS;
  room.plantStage = 0;
  room.wilted = false;
  room.focusedSeconds = 0;
  room.milestoneMark = 0;
  room.participants.forEach((p) => {
    p.distracted = false;
    p.hiddenAt = null;
  });
  io.to(roomId).emit("system", { message: "Focus round started. 25 minutes — no tab-switching." });
  broadcastState(roomId);
}

function startBreak(roomId) {
  const room = rooms[roomId];
  room.phase = "break";
  room.phaseEndsAt = Date.now() + BREAK_MS;
  io.to(roomId).emit("system", { message: "Break time. Stretch, chat, refill your drink." });
  broadcastState(roomId);
}

function goIdle(roomId) {
  const room = rooms[roomId];
  room.phase = "idle";
  room.phaseEndsAt = null;
  broadcastState(roomId);
}

function ensureTicking(roomId) {
  const room = rooms[roomId];
  if (room.interval) return;
  room.interval = setInterval(() => tick(roomId), TICK_MS);
}

function stopTickingIfEmpty(roomId) {
  const room = rooms[roomId];
  if (room.participants.size === 0 && room.interval) {
    clearInterval(room.interval);
    room.interval = null;
    room.phase = "idle";
    room.phaseEndsAt = null;
    room.plantStage = 0;
    room.wilted = false;
    room.focusedSeconds = 0;
    room.milestoneMark = 0;
  }
}

function tick(roomId) {
  const room = rooms[roomId];
  if (room.participants.size === 0) {
    stopTickingIfEmpty(roomId);
    return;
  }
  if (room.phase === "idle") return;

  const msLeft = room.phaseEndsAt - Date.now();

  if (room.phase === "focus" && !room.wilted) {
    room.focusedSeconds += 1;
    const progress = 1 - Math.max(msLeft, 0) / FOCUS_MS;
    const nextStage = Math.min(4, Math.floor(progress * 5));
    if (nextStage !== room.plantStage) {
      room.plantStage = nextStage;
      io.to(roomId).emit("plant-grew", { stage: room.plantStage });
    }
    if (room.focusedSeconds - room.milestoneMark >= MILESTONE_STEP_SEC) {
      room.milestoneMark += MILESTONE_STEP_SEC;
      io.to(roomId).emit("milestone", {
        minutes: room.milestoneMark / 60,
        message: milestoneMessage(room.milestoneMark / 60),
      });
    }
  }

  io.to(roomId).emit("tick", { msLeft: Math.max(msLeft, 0), phase: room.phase });

  if (msLeft <= 0) {
    if (room.phase === "focus") {
      startBreak(roomId);
    } else if (room.phase === "break") {
      startFocus(roomId);
    }
    return;
  }
}

function milestoneMessage(minutes) {
  const pool = [
    "still here, still growing.",
    "the room is holding its breath with you.",
    "nobody's blinked. keep going.",
    "the plant just heard that. it's proud.",
    "this is the boring middle part. you're doing it anyway.",
  ];
  const line = pool[Math.floor(Math.random() * pool.length)];
  return `${minutes} minutes in — ${line}`;
}

function wiltRoom(roomId, byNickname) {
  const room = rooms[roomId];
  if (room.wilted || room.phase !== "focus") return;
  room.wilted = true;
  io.to(roomId).emit("plant-wilted", { by: byNickname });
  io.to(roomId).emit("system", { message: `${byNickname} stepped away. The plant is wilting for everyone.` });
  broadcastState(roomId);
}

// ---- Socket handlers ----------------------------------------------------
io.on("connection", (socket) => {
  socket.data.roomId = null;
  socket.data.nickname = randomNickname();

  socket.join("lobby");
  socket.emit("lobby-rooms", ROOM_DEFS);
  socket.emit("your-nickname", socket.data.nickname);

  socket.on("set-nickname", (nickname) => {
    const clean = String(nickname || "").trim().slice(0, 20);
    if (clean.length >= 2) {
      socket.data.nickname = clean;
      if (socket.data.roomId) {
        const room = rooms[socket.data.roomId];
        const p = room.participants.get(socket.id);
        if (p) p.nickname = clean;
        broadcastState(socket.data.roomId);
      }
    }
  });

  socket.on("join-room", (roomId) => {
    if (!rooms[roomId]) return;
    // leave any previous room first
    if (socket.data.roomId && socket.data.roomId !== roomId) {
      leaveRoom(socket);
    }
    socket.leave("lobby");
    socket.join(roomId);
    socket.data.roomId = roomId;
    const room = rooms[roomId];
    room.participants.set(socket.id, {
      nickname: socket.data.nickname,
      distracted: false,
      hiddenAt: null,
    });
    ensureTicking(roomId);
    socket.emit("joined-room", { roomId, def: ROOM_DEFS.find((d) => d.id === roomId) });
    io.to(roomId).emit("system", { message: `${socket.data.nickname} joined the room.` });
    broadcastState(roomId);
  });

  socket.on("start-focus", () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms[roomId];
    if (room.phase === "idle") startFocus(roomId);
  });

  socket.on("tab-hidden", () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms[roomId];
    const p = room.participants.get(socket.id);
    if (!p || room.phase !== "focus" || room.wilted) return;
    p.distracted = true;
    p.hiddenAt = Date.now();
    broadcastState(roomId);
    setTimeout(() => {
      if (p.distracted && p.hiddenAt && room.participants.has(socket.id)) {
        wiltRoom(roomId, p.nickname);
      }
    }, WILT_GRACE_MS);
  });

  socket.on("tab-visible", () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms[roomId];
    const p = room.participants.get(socket.id);
    if (!p) return;
    p.distracted = false;
    p.hiddenAt = null;
    broadcastState(roomId);
  });

  socket.on("chat-message", (text) => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms[roomId];
    if (room.phase !== "break") return;
    const clean = String(text || "").trim().slice(0, 240);
    if (!clean) return;
    io.to(roomId).emit("chat-message", {
      nickname: socket.data.nickname,
      text: clean,
      ts: Date.now(),
    });
  });

  socket.on("emote", (emoteId) => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const allowed = ["sprout", "coffee", "star", "leaf-heart", "candle", "rain"];
    if (!allowed.includes(emoteId)) return;
    io.to(roomId).emit("emote", {
      nickname: socket.data.nickname,
      emoteId,
      ts: Date.now(),
    });
  });

  socket.on("leave-room", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));

  function leaveRoom(sock) {
    const roomId = sock.data.roomId;
    if (!roomId || !rooms[roomId]) return;
    const room = rooms[roomId];
    const p = room.participants.get(sock.id);
    room.participants.delete(sock.id);
    sock.leave(roomId);
    sock.data.roomId = null;
    if (p && room.phase === "focus" && !room.wilted) {
      // leaving mid-focus wilts the plant too — not just switching tabs
      wiltRoom(roomId, p.nickname);
    }
    if (p) io.to(roomId).emit("system", { message: `${p.nickname} left the room.` });
    stopTickingIfEmpty(roomId);
    broadcastState(roomId);
  }
});

server.listen(PORT, () => {
  console.log(`FokusBareng listening on http://localhost:${PORT}`);
});
