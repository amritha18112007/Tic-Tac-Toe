import express from "express";
import http from "http";
import { Server } from "socket.io";

const app = express();
app.use(express.static("public"));

const server = http.createServer(app);
const io = new Server(server);
const rooms = new Map();

// All 8 possible winning combinations
const win = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

// Generate a unique 6-character room code
function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}

// Check if any winning pattern is completed
function checkWinner(board) {
  for (const [a, b, c] of win) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], winningCells: [a, b, c] };
    }
  }
  return null;
}

// Build the state object sent to both players
function getGameState(room) {
  return {
    board: room.board,
    turn: room.turn,
    players: {
      X: room.players.X?.name,
      O: room.players.O?.name
    },
    scores: room.scores
  };
}

// List of open rooms waiting for a 2nd player
function getAvailableRooms() {
  const available = [];
  for (const [code, room] of rooms.entries()) {
    if (room.status === "waiting" && room.players.O === null) {
      available.push({
        roomCode: code,
        hostName: room.players.X?.name || "Player 1"
      });
    }
  }
  return available;
}

// Push the latest open rooms list to everyone
function broadcastAvailableRooms() {
  io.emit("availableRooms", getAvailableRooms());
}

io.on("connection", (socket) => {
  console.log("Connected:", socket.id);
  socket.emit("availableRooms", getAvailableRooms());

  // 1. CREATE ROOM
  socket.on("createRoom", ({ playerName }) => {
    const roomCode = generateRoomCode();
    const room = {
      code: roomCode,
      board: ["", "", "", "", "", "", "", "", ""],
      turn: "X",
      starter: "X",
      status: "waiting",
      players: {
        X: { id: socket.id, name: playerName || "Player 1" },
        O: null
      },
      scores: { X: 0, O: 0, ties: 0 }
    };

    rooms.set(roomCode, room);
    socket.join(roomCode);
    socket.data.roomCode = roomCode;
    socket.data.mark = "X";

    socket.emit("roomCreated", { roomCode, myMark: "X" });
    broadcastAvailableRooms();
  });

  // 2. JOIN ROOM
  socket.on("joinRoom", ({ roomCode, playerName }) => {
    const code = (roomCode || "").trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      socket.emit("roomError", { message: "Room not found. Check the code." });
      return;
    }

    if (room.players.O !== null) {
      socket.emit("roomError", { message: "Room is full (max 2 players)." });
      return;
    }

    room.players.O = { id: socket.id, name: playerName || "Player 2" };
    room.status = "playing";

    socket.join(code);
    socket.data.roomCode = code;
    socket.data.mark = "O";

    socket.emit("roomJoined", { roomCode: code, myMark: "O" });
    io.to(code).emit("gameUpdate", getGameState(room));
    broadcastAvailableRooms();
  });

  // 3. MAKE MOVE
  socket.on("makeMove", ({ roomCode, index }) => {
    const room = rooms.get(roomCode);
    if (!room || room.status !== "playing") return;

    const playerMark = socket.data.mark;
    if (!playerMark || room.turn !== playerMark) return;
    if (index < 0 || index > 8 || room.board[index] !== "") return;

    room.board[index] = playerMark;

    // Check win
    const winResult = checkWinner(room.board);
    if (winResult) {
      room.status = "finished";
      room.scores[winResult.winner] += 1;

      io.to(roomCode).emit("gameUpdate", getGameState(room));
      io.to(roomCode).emit("gameOver", {
        winner: winResult.winner,
        winningCells: winResult.winningCells
      });
      return;
    }

    // Check draw
    const isDraw = room.board.every((cell) => cell !== "");
    if (isDraw) {
      room.status = "finished";
      room.scores.ties += 1;

      io.to(roomCode).emit("gameUpdate", getGameState(room));
      io.to(roomCode).emit("gameOver", {
        winner: null,
        winningCells: []
      });
      return;
    }

    // Switch turn
    room.turn = room.turn === "X" ? "O" : "X";
    io.to(roomCode).emit("gameUpdate", getGameState(room));
  });

  // 4. RESTART REQUEST (send only to the opponent)
  socket.on("restartRequest", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room) return;
    socket.to(roomCode).emit("restartRequested");
  });

  // 5. RESTART RESPONSE (accept or reject)
  socket.on("restartResponse", ({ roomCode, accepted }) => {
    const room = rooms.get(roomCode);
    if (!room) return;

    if (accepted) {
      room.board = ["", "", "", "", "", "", "", "", ""];
      room.starter = room.starter === "X" ? "O" : "X";
      room.turn = room.starter;
      room.status = "playing";
      io.to(roomCode).emit("gameUpdate", getGameState(room));
    } else {
      socket.to(roomCode).emit("restartRejected");
    }
  });

  // 6. DISCONNECT
  socket.on("disconnect", () => {
    const roomCode = socket.data.roomCode;
    if (!roomCode) return;

    const room = rooms.get(roomCode);
    if (!room) return;

    socket.to(roomCode).emit("opponentDisconnected");
    rooms.delete(roomCode);
    broadcastAvailableRooms();
  });
});

server.listen(3000, () => {
  console.log(`Server running at http://localhost:3000`);
});