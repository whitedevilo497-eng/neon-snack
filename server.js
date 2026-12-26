
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(__dirname));

let waitingPlayer = null;
let rooms = {};

io.on("connection", (socket) => {
  console.log("Player connected:", socket.id);

  socket.on("findMatch", () => {
    if (socket.data.room) return;

    if (waitingPlayer && waitingPlayer.connected) {
      const player1 = waitingPlayer;
      const player2 = socket;

      waitingPlayer = null;

      const room = "room_" + player1.id + "_" + player2.id;

      player1.join(room);
      player2.join(room);

      rooms[room] = {
        players: [player1.id, player2.id],
        hp: {
          [player1.id]: 100,
          [player2.id]: 100
        },
        active: true
      };

      player1.data.room = room;
      player2.data.room = room;

      player1.emit("matchFound", { role: 1 });
      player2.emit("matchFound", { role: 2 });

      io.to(room).emit("gameUpdate", {
        hp: rooms[room].hp,
        message: "Battle started!"
      });
    } else {
      waitingPlayer = socket;
      socket.emit("waiting", "Searching for opponent...");
    }
  });

  socket.on("attack", () => {
    const room = socket.data.room;
    const game = rooms[room];

    if (!game || !game.active) return;
    if (!game.players.includes(socket.id)) return;

    const opponent = game.players.find(id => id !== socket.id);

    const damage = Math.floor(Math.random() * 12) + 8;

    game.hp[opponent] = Math.max(0, game.hp[opponent] - damage);

    if (game.hp[opponent] <= 0) {
      game.active = false;

      io.to(room).emit("gameOver", {
        winner: socket.id
      });
    }

    io.to(room).emit("gameUpdate", {
      hp: game.hp,
      attacker: socket.id,
      damage
    });
  });

  socket.on("disconnect", () => {
    if (waitingPlayer === socket) {
      waitingPlayer = null;
    }

    const room = socket.data.room;
    if (room && rooms[room]) {
      io.to(room).emit("opponentLeft");
      delete rooms[room];
    }

    console.log("Player disconnected:", socket.id);
  });
});

server.listen(PORT, () => {
  console.log("Neon Snack Showdown running on port " + PORT);
});
