const socket = io();

let playerName = "";
let currentRoomCode = "";
let myMark = "";
let currentTurn = "";
let isLeaving = false;
const cells = document.querySelectorAll(".cell");

function showScreen(screenId) {
    document.getElementById("screen-register").hidden = true;
    document.getElementById("screen-room").hidden = true;
    document.getElementById("screen-waiting").hidden = true;
    document.getElementById("screen-game").hidden = true;
    document.getElementById(screenId).hidden = false;
}

function showPopUp(popUpId) {
    document.getElementById(popUpId).hidden = false;
}

function hidePopUp(popUpId) {
    document.getElementById(popUpId).hidden = true;
}

function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.append(toast);
    setTimeout(() => {
        toast.classList.add("hide");
        setTimeout(() => toast.remove(), 250);
    }, 2000);
}

showScreen("screen-register");
hidePopUp("modal-result");
hidePopUp("modal-restart");
hidePopUp("modal-disconnect");

let continueBtn = document.getElementById("btn-continue");
continueBtn.onclick = function () {
    playerName = document.getElementById("player-name").value.trim();
    let error = document.getElementById("register-error");
    if (playerName === "") {
        error.textContent = "Please enter your name.";
        error.hidden = false;
        return;
    }
    error.hidden = true;
    document.getElementById("display-player-name").textContent = playerName;
    showScreen("screen-room");
};

let createBtn = document.getElementById("btn-create-room");
createBtn.onclick = function () {
    socket.emit("createRoom", { playerName });
};

let joinBtn = document.getElementById("btn-join-room");
joinBtn.onclick = function () {
    const code = document.getElementById("room-code-input").value.trim().toUpperCase();
    socket.emit("joinRoom", { roomCode: code, playerName });
};

let copyBtn = document.getElementById("btn-copy-code");
copyBtn.onclick = function () {
    showToast("Room code copied!");
        navigator.clipboard.writeText(currentRoomCode).catch(() => { });
};

for (let i = 0; i < cells.length; i++) {
    cells[i].onclick = function () {
        if (currentTurn !== myMark) {
            showToast("It's your opponent's turn!", "warning");
            return;
        }
        socket.emit("makeMove", {
            roomCode: currentRoomCode,
            index: Number(cells[i].dataset.index)
        });
    };
}

function askRestart() {
    hidePopUp("modal-result");
    showToast("Restart request sent. Waiting for opponent...", "warning");
    socket.emit("restartRequest", { roomCode: currentRoomCode });
}
document.getElementById("btn-restart").onclick = askRestart;
document.getElementById("btn-play-again").onclick = askRestart;
document.getElementById("btn-restart-accept").onclick = function () {
    hidePopUp("modal-restart");
    socket.emit("restartResponse", { roomCode: currentRoomCode, accepted: true });
};

document.getElementById("btn-restart-reject").onclick = function () {
    hidePopUp("modal-restart");
    socket.emit("restartResponse", { roomCode: currentRoomCode, accepted: false });
};

document.getElementById("btn-quit").onclick = function () {
    isLeaving = true;
    window.location.reload();
};

document.getElementById("btn-disconnect-leave").onclick = function () {
    isLeaving = true;
    window.location.reload();
};

socket.on("roomCreated", function (data) {
    currentRoomCode = data.roomCode;
    myMark = data.myMark;
    document.getElementById("waiting-room-code").textContent = currentRoomCode;
    document.getElementById("game-room-code").textContent = currentRoomCode;
    document.getElementById("waiting-player-name").textContent = playerName;
    document.getElementById("waiting-player-mark").textContent = myMark;
    showScreen("screen-waiting");
});

socket.on("roomJoined", function (data) {
    currentRoomCode = data.roomCode;
    myMark = data.myMark;
    document.getElementById("game-room-code").textContent = currentRoomCode;
    showScreen("screen-game");
});

socket.on("roomError", function (data) {
    let error = document.getElementById("room-error");
    error.textContent = data.message;
    error.hidden = false;
});

socket.on("gameUpdate", function (data) {
    showScreen("screen-game");
    hidePopUp("modal-result");
    hidePopUp("modal-restart");
    currentTurn = data.turn;
    for (let i = 0; i < cells.length; i++) {
        cells[i].textContent = data.board[i];
        cells[i].disabled = false;
        cells[i].className = "cell";
        if (data.board[i] === "X") {
            cells[i].className = "cell mark-x occupied";
        } else if (data.board[i] === "O") {
            cells[i].className = "cell mark-o occupied";
        }
    }
    let turnMark = document.getElementById("turn-mark");
    turnMark.textContent = data.turn;
    turnMark.className = data.turn === "X" ? "mark-x" : "mark-o";
    if (data.players) {
        document.getElementById("player-x-name").textContent = data.players.X;
        document.getElementById("player-o-name").textContent = data.players.O;
    }
    if (data.scores) {
        document.getElementById("score-x").textContent = data.scores.X;
        document.getElementById("score-o").textContent = data.scores.O;
        document.getElementById("score-ties").textContent = data.scores.ties;
    }
});

socket.on("gameOver", function (data) {
    for (let i = 0; i < data.winningCells.length; i++) {
        let cell = cells[data.winningCells[i]];
        cell.classList.add(data.winner === "X" ? "win-x" : "win-o");
    }
    const resultMark = document.getElementById("result-mark");
    const resultText = document.getElementById("result-text");
    resultMark.textContent = "";
    resultMark.hidden = true;
    if (!data.winner) {
        resultText.textContent = "It's a Draw";
    } else if (data.winner === myMark) {
        resultText.textContent = "You Win!";
    } else {
        resultText.textContent = "You Lose!";
    }
    showPopUp("modal-result");
});

socket.on("restartRequested", function () {
    showPopUp("modal-restart");
});

socket.on("restartRejected", function () {
    showToast("Opponent rejected the restart request.", "error");
});

socket.on("opponentDisconnected", function () {
    hidePopUp("modal-result");
    hidePopUp("modal-restart");
    showPopUp("modal-disconnect");
    for (let i = 0; i < cells.length; i++) {
        cells[i].disabled = true;
    }
});

window.addEventListener("beforeunload", function (e) {
    if (currentRoomCode && !isLeaving) {
        e.preventDefault();
    }
});

socket.on("availableRooms", function (roomsList) {
    const listEl = document.getElementById("available-rooms-list");
    listEl.innerHTML = "";
    if (!roomsList || roomsList.length === 0) {
        listEl.innerHTML = '<p class="subtitle">No open rooms yet.</p>';
        return;
    }
    roomsList.forEach(function (room) {
        const btn = document.createElement("button");
        btn.className = "room-item";
        btn.innerHTML = `
            <span>${room.hostName}</span>
            <span class="room-item-code">${room.roomCode}</span>`;
        btn.onclick = function () {
            document.getElementById("room-code-input").value = room.roomCode;
            showToast(`Copied room ${room.roomCode}!`);
                navigator.clipboard.writeText(room.roomCode).catch(() => { });
        };

        listEl.append(btn);
    });
});