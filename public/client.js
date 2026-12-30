const socket = io();

let playerName = "";
let currentRoomCode = "";
let myMark = "";
let currentTurn = "";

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

showScreen("screen-register");
hidePopUp("modal-result");
hidePopUp("modal-restart");


let continueBtn = document.getElementById("btn-continue");
continueBtn.onclick = function () {
    playerName = document.getElementById("player-name").value.trim();
    let error = document.getElementById("register-error");
    if (playerName == "") {
        error.textContent = "Please enter your name.";
        error.hidden = false;
        return;
    }
    error.hidden = true;
    let displayPlayer = document.getElementById("display-player-name");
    displayPlayer.textContent = playerName;
    showScreen("screen-room");
}

let createBtn = document.getElementById("btn-create-room");
createBtn.onclick = function () {
    socket.emit("createRoom", { playerName: playerName });
}

let joinBtn = document.getElementById("btn-join-room");
joinBtn.onclick = function () {
    const code = document.getElementById("room-code-input").value.trim().toUpperCase();
    socket.emit("joinRoom", { roomCode: code, playerName: playerName });
}

let copyBtn = document.getElementById("btn-copy-code");
copyBtn.onclick = function () {
    navigator.clipboard.writeText(currentRoomCode);
    showToast("Room code copied!");
}

for (let i = 0; i < cells.length; i++) {
    cells[i].onclick = function () {
        socket.emit("makeMove", { roomCode: currentRoomCode, index: Number(cells[i].dataset.index) });
    }
}

function askRestart() {
    hidePopUp("modal-result");
    showToast("Restart request sent. Waiting for opponent...", "warning");
    socket.emit("restartRequest", { roomCode: currentRoomCode });
}

let restartBtn = document.getElementById("btn-restart");
restartBtn.onclick = askRestart;

let playBtn = document.getElementById("btn-play-again");
playBtn.onclick = askRestart;


let acceptBtn = document.getElementById("btn-restart-accept");
acceptBtn.onclick = function () {
    hidePopUp("modal-restart");
    socket.emit("restartResponse", { roomCode: currentRoomCode, accepted: true });
};


let rejectBtn = document.getElementById("btn-restart-reject");
rejectBtn.onclick = function () {
    hidePopUp("modal-restart");
    socket.emit("restartResponse", { roomCode: currentRoomCode, accepted: false });
};

let quit = document.getElementById("btn-quit");
quit.onclick = function () {
    isLeaving = true;
    window.location.reload();
}

socket.on("roomCreated", function (data) {
    currentRoomCode = data.roomCode;
    myMark = data.myMark;

    let waitCode = document.getElementById("waiting-room-code");
    waitCode.textContent = currentRoomCode;
    let gameCode = document.getElementById("game-room-code");
    gameCode.textContent = currentRoomCode;
    let waitname = document.getElementById("waiting-player-name");
    waitname.textContent = playerName;
    let waitmark = document.getElementById("waiting-player-mark");
    waitmark.textContent = myMark;
    showScreen('screen-waiting');
})

socket.on("roomJoined", function (data) {
    currentRoomCode = data.roomCode;
    myMark = data.myMark;
    let roomCode = document.getElementById("game-room-code");
    roomCode.textContent = currentRoomCode;
    showScreen('screen-game');

})

socket.on("roomError", function (data) {
    let error = document.getElementById("room-error");
    error.textContent = data.message;
    error.hidden = false;
})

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
    if (data.turn === myMark) {
        showToast("Your turn!", "info");
    } else {
        showToast("Opponent's turn!", "info");
    }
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
        if (data.winner == "X") {
            cell.classList.add("win-x");
        } else {
            cell.classList.add("win-o");
        }
    }
    const resultMark = document.getElementById("result-mark");
    const resultText = document.getElementById("result-text");

    resultMark.textContent = "";
    resultMark.hidden = true;

    if (!data.winner) {
        resultText.textContent = "It's a Draw";
    } else if (data.winner == myMark) {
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
})

socket.on("opponentDisconnected", function () {
    showPopUp("screen-game");
    hidePopUp("modal-result");
    hidePopUp("modal-restart");

    for (let i = 0; i < cells.length; i++) {
        cells[i].disabled = true;
    }
})
hidePopUp("modal-disconnect");

document.getElementById("btn-disconnect-leave").onclick = function () {
    isLeaving = true;
    window.location.reload();
};

socket.on("opponentDisconnected", function () {
    hidePopUp("modal-result");
    hidePopUp("modal-restart");
    showScreen("modal-disconnect");

    for (let i = 0; i < cells.length; i++) {
        cells[i].disabled = true;
    }
});


function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = "toast " + type;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, 1000);
}

let isLeaving = false;

window.addEventListener("beforeunload", function (e) {
    if (currentRoomCode && !isLeaving) {
        e.preventDefault();
    }
});

socket.on("availableRooms", function (roomsList) {
    const listEl = document.getElementById("available-rooms-list");
    listEl.innerHTML = "";
    if (!roomsList || roomsList.length === 0)
        listEl.innerHTML = '<p class="subtitle">No open rooms yet.</p>';

    roomsList.forEach(function (room) {
        const btn = document.createElement("button");
        btn.className = "room-item";
        btn.innerHTML = `
      <span>${room.hostName} </span>
      <span class="room-item-code">${room.roomCode}</span>`;

        btn.onclick = function () {
            document.getElementById("room-code-input").value = room.roomCode;
            navigator.clipboard.writeText(room.roomCode);
            showToast(`Copied room ${room.roomCode}!`);
        };

        listEl.appendChild(btn);
    });
});