import express from "express";
import http from "http";
import { Server } from "socket.io";

const app = express();
app.use(express.static("public"));
const server = http.createServer(app);
const io = new Server(server);

// 5. Listen for a player connecting
io.on("connection", (socket) => {
    console.log("A player connected! ID:", socket.id);

    // Listen when player closes their tab
    socket.on("disconnect", () => {
        console.log("Player disconnected:", socket.id);
    });
});

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});