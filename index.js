const express = require('express');
const app = express();
const http = require('http').Server(app);
const io = require('socket.io')(http);

// game state
// initialize game state when first player joins
let gameState = {
    players: {},
    playerList: [],
    scores: {},
    currentPlayerIndex: 0,
    gameStarted: false,
    boardData: Array(4).fill(null).map(() => Array(4).fill(null)),
    poolBlocks: [],
    usedBlocks: new Set()
};

// player timer
let playerTimers = {};
const PLAYER_TIMEOUT = 60000; // 60 seconds timeout


// static file service
app.use(express.static('public'));

app.get('/', (req, res) => {
    res.sendFile(__dirname + '/public/Gameapplication.html');
});

// initialize pool blocks
function initPoolBlocks() {
    const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'cyan', 'magenta', 'pink'];
    const shapes = [
        { symbol: '■', name: 'square' },
        { symbol: '●', name: 'circle' },
        { symbol: '▲', name: 'triangle' },
        { symbol: '★', name: 'star' }
    ];

    const shuffledColors = [...colors].sort(() => Math.random() - 0.5).slice(0, 4);
    const shuffledShapes = [...shapes].sort(() => Math.random() - 0.5);

    gameState.poolBlocks = [];
    gameState.usedBlocks.clear();

    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            const blockIndex = row * 4 + col;
            console.log(`Server: initPoolBlocks adding block ${blockIndex}: shape=${shuffledShapes[row].name}, color=${shuffledColors[col]}`);
            gameState.poolBlocks.push({
                shape: shuffledShapes[row].name,
                symbol: shuffledShapes[row].symbol,
                color: shuffledColors[col],
                index: blockIndex,
                used: false
            });
        }
    }
    console.log('Server: initPoolBlocks created', gameState.poolBlocks.length, 'blocks');
}

// start player timer   
function startPlayerTimer(playerName) {
    // clear existing timer if any
    if (playerTimers[playerName]) {
        clearTimeout(playerTimers[playerName]);
    }
    // set new timer for player
    playerTimers[playerName] = setTimeout(() => {
        console.log(`Player ${playerName} timed out, removing...`);
        // remove player from player list
        const index = gameState.playerList.indexOf(playerName);
        if (index === -1) return;

        const socketId = Object.keys(gameState.players).find(key => gameState.players[key] === playerName);
        if (socketId) {
            delete gameState.players[socketId];
        }
        gameState.playerList.splice(index, 1);
        delete gameState.scores[playerName];
        delete playerTimers[playerName];

        // notify removed player that they have been removed
        if (socketId) {
            io.to(socketId).emit('player-removed');
        }

        // adjust current player index if any player left game
        if (gameState.playerList.length > 0) {
            if (index <= gameState.currentPlayerIndex) {
                gameState.currentPlayerIndex = gameState.currentPlayerIndex % gameState.playerList.length;
            }
            const newCurrentPlayer = gameState.playerList[gameState.currentPlayerIndex];
            startPlayerTimer(newCurrentPlayer);
        }

        // broadcast update state
        broadcastGameState();
        broadcastLeaderboard();
        broadcastPoolState();
    }, PLAYER_TIMEOUT);
}

// stop player timer   
function stopPlayerTimer(playerName) {
    if (playerTimers[playerName]) {
        clearTimeout(playerTimers[playerName]);
        delete playerTimers[playerName];
    }
}

// broadcast game state to all clients
// broadcast game state
function broadcastGameState() {
    io.emit('game-state', {
        boardData: gameState.boardData,
        currentPlayer: gameState.playerList[gameState.currentPlayerIndex],
        currentPlayerIndex: gameState.currentPlayerIndex,
        playerList: gameState.playerList,
        scores: gameState.scores,
        poolBlocks: gameState.poolBlocks
    });
}

// broadcast pool state to all clients
function broadcastPoolState() {
    console.log('Server: broadcastPoolState sending', gameState.poolBlocks.length, 'blocks');
    io.emit('pool-state', {
        poolBlocks: gameState.poolBlocks
    });
}

// broadcast leaderboard to all clients
function broadcastLeaderboard() {
    const leaderboard = gameState.playerList.map(playerName => ({
        name: playerName,
        score: gameState.scores[playerName] || 0
    }));
    io.emit('leaderboard-update', leaderboard);
}

io.on('connection', (socket) => {
    console.log('player connected:', socket.id);

    socket.emit('game-state', {
        boardData: gameState.boardData,
        currentPlayer: gameState.playerList[gameState.currentPlayerIndex],
        currentPlayerIndex: gameState.currentPlayerIndex,
        playerList: gameState.playerList,  
        scores: gameState.scores,
        poolBlocks: gameState.poolBlocks
    });

    socket.on('player-join', (playerName) => {
        console.log('player joined:', playerName);

        if (!gameState.players[socket.id]) {
            gameState.players[socket.id] = playerName;
            gameState.playerList.push(playerName);
            gameState.scores[playerName] = gameState.scores[playerName] || 0;

            // if first player, initialize pool blocks
            if (gameState.playerList.length === 1) {
                initPoolBlocks();
                gameState.boardData = Array(4).fill(null).map(() => Array(4).fill(null));
                // start player timer
                startPlayerTimer(playerName);
            }
            // new player joins, continue game, no reset of pool blocks and board
            console.log('Server: Sending game-state with poolBlocks.length =', gameState.poolBlocks.length);
            console.log('Server: poolBlocks used status:', gameState.poolBlocks.map(b => b.used));

            broadcastGameState();
            broadcastLeaderboard();
            broadcastPoolState();
        }
    });

    socket.on('place-block', (data) => {
        const { row, col, block, playerName } = data;

        const currentPlayer = gameState.playerList[gameState.currentPlayerIndex];
        if (playerName !== currentPlayer) {
            socket.emit('error', 'Not your turn');
            return;
        }

        gameState.boardData[row][col] = {
            shape: block.shape,
            color: block.color,
            playerId: playerName
        };

        const poolBlock = gameState.poolBlocks.find(b =>
            b.shape === block.shape && b.color === block.color
        );
        if (poolBlock) {
            poolBlock.used = true;
        }

        // check if any blocks can be eliminated after placing the new block
        const eliminatedBlocks = checkElimination(gameState.boardData, row, col);
        let earnedScore = 0;
        if (eliminatedBlocks.length > 0) {
            // calculate score
            earnedScore = eliminatedBlocks.length;
            gameState.scores[playerName] = (gameState.scores[playerName] || 0) + earnedScore;
            
            // eliminate blocks and put them back to pool
            eliminatedBlocks.forEach(({row, col}) => {
                const eliminatedBlock = gameState.boardData[row][col];
                if (eliminatedBlock) {
                    // find the corresponding block in pool blocks and mark it as unused
                    const poolBlock = gameState.poolBlocks.find(b =>
                        b.shape === eliminatedBlock.shape && b.color === eliminatedBlock.color
                    );
                    if (poolBlock) {
                        poolBlock.used = false;
                    }
                    // clear block on board data
                    gameState.boardData[row][col] = null;
                }
            });

            // broadcast elimination success message to all players, and specially notify current player
            io.emit('elimination-success', {
                playerName: playerName,
                score: earnedScore
            });
        }

        // check if board is full
        const isBoardFull = gameState.boardData.every(row => row.every(cell => cell !== null));
        if (isBoardFull) {
            // give current player 16 points
            gameState.scores[playerName] = (gameState.scores[playerName] || 0) + 16;
            
            // broadcast board cleared message
            io.emit('board-cleared', {
                playerName: playerName,
                score: 16
            });
            
            // clear board
            gameState.boardData = Array(4).fill(null).map(() => Array(4).fill(null));
            
            // restore all pool blocks
            gameState.poolBlocks.forEach(block => {
                block.used = false;
            });
        }

        // switch to next player in list
        gameState.currentPlayerIndex = (gameState.currentPlayerIndex + 1) % gameState.playerList.length;

        // start timer for new current player
        const newCurrentPlayer = gameState.playerList[gameState.currentPlayerIndex];
        startPlayerTimer(newCurrentPlayer);

        broadcastGameState();
        broadcastPoolState();
        broadcastLeaderboard();
    })

    // player action event, used to reset timer
    socket.on('player-action', () => {
        const playerName = gameState.players[socket.id];
        if (playerName) {
            startPlayerTimer(playerName);
        }
    });

    // block drawn event
    socket.on('block-drawn', (data) => {
        const playerName = gameState.players[socket.id];
        if (playerName) {
            // find first unused matching block
            const poolBlock = gameState.poolBlocks.find(b =>
                b.shape === data.shape && b.color === data.color && !b.used
            );
            if (poolBlock) {
                poolBlock.used = true;
                // broadcast updated pool state
                broadcastPoolState();
            }
        }
    });

// check if any blocks can be eliminated after placing the new block
function checkElimination(board, newRow, newCol) {
    const eliminated = new Set();
    
    // check all rows
    for (let row = 0; row < 4; row++) {
        checkLine(board, row, 0, 0, 1, eliminated);
    }
    // check all columns
    for (let col = 0; col < 4; col++) {
        checkLine(board, 0, col, 1, 0, eliminated);
    }
    // check main diagonal lines
    checkLine(board, 0, 0, 1, 1, eliminated);
    // check secondary diagonal lines
    checkLine(board, 0, 3, 1, -1, eliminated);
    
    // convert Set to array
    return Array.from(eliminated).map(str => {
        const [row, col] = str.split('-').map(Number);
        return { row, col };
    });
}

// check if any consecutive blocks of the same color or shape in a row/column/diagonal
function checkLine(board, startRow, startCol, rowStep, colStep, eliminated) {
    // check color
    let consecutiveCount = 0;
    let currentColor = null;
    let currentBlocks = [];
    
    for (let i = 0; i < 4; i++) {
        const row = startRow + i * rowStep;
        const col = startCol + i * colStep;
        const block = board[row][col];
        
        if (block) {
            if (block.color === currentColor) {
                // color is the same, continue counting
                consecutiveCount++;
                currentBlocks.push({ row, col });
            } else {
                // color is different, check if there are at least 3 consecutive blocks
                if (consecutiveCount >= 3) {
                    currentBlocks.forEach(b => eliminated.add(`${b.row}-${b.col}`));
                }
                // reset counting
                consecutiveCount = 1;
                currentColor = block.color;
                currentBlocks = [{ row, col }];
            }
        } else {

            if (consecutiveCount >= 3) {
                currentBlocks.forEach(b => eliminated.add(`${b.row}-${b.col}`));
            }
            // reset counting
            consecutiveCount = 0;
            currentColor = null;
            currentBlocks = [];
        }
    }
    // check last consecutive sequence
    if (consecutiveCount >= 3) {
        currentBlocks.forEach(b => eliminated.add(`${b.row}-${b.col}`));
    }
    
    // check shape
    consecutiveCount = 0;
    let currentShape = null;
    currentBlocks = [];
    
    for (let i = 0; i < 4; i++) {
        const row = startRow + i * rowStep;
        const col = startCol + i * colStep;
        const block = board[row][col];
        
        if (block) {
            if (block.shape === currentShape) {
                // shape is the same, continue counting
                consecutiveCount++;
                currentBlocks.push({ row, col });
            } else {
                // shape is different, check if there are at least 3 consecutive blocks
                if (consecutiveCount >= 3) {
                    currentBlocks.forEach(b => eliminated.add(`${b.row}-${b.col}`));
                }
                // reset counting
                consecutiveCount = 1;
                currentShape = block.shape;
                currentBlocks = [{ row, col }];
            }
        } else {
            // empty cell, check if there are at least 3 consecutive blocks
            if (consecutiveCount >= 3) {
                currentBlocks.forEach(b => eliminated.add(`${b.row}-${b.col}`));
            }
            // reset counting
            consecutiveCount = 0;
            currentShape = null;
            currentBlocks = [];
        }
    }
    // check last consecutive sequence
    if (consecutiveCount >= 3) {
        currentBlocks.forEach(b => eliminated.add(`${b.row}-${b.col}`));
    }
}
        


    socket.on('update-score', (data) => {
        const { playerName, score } = data;
        gameState.scores[playerName] = score;
        broadcastLeaderboard();
        broadcastGameState();
    });

    socket.on('switch-player', () => {
        gameState.currentPlayerIndex = (gameState.currentPlayerIndex + 1) % gameState.playerList.length;
        broadcastGameState();
    });

    socket.on('board-full', () => {
        // give current player 16 points
        const currentPlayer = gameState.playerList[gameState.currentPlayerIndex];
        gameState.scores[currentPlayer] = (gameState.scores[currentPlayer] || 0) + 16;
        
        // clear board
        gameState.boardData = Array(4).fill(null).map(() => Array(4).fill(null));
        
        // restore all shared pool blocks
        gameState.poolBlocks.forEach(block => {
            block.used = false;
        });
        
        // broadcast updated state
        broadcastGameState();
        broadcastPoolState();
        broadcastLeaderboard();
    });

    socket.on('eliminate-blocks', (data) => {
        const { positions } = data;

        for (const pos of positions) {
            gameState.boardData[pos.row][pos.col] = null;
        }

        broadcastGameState();
    });

    socket.on('disconnect', () => {
        console.log('player disconnected:', socket.id);

        const playerName = gameState.players[socket.id];
        if (playerName) {
            // stop timer
            stopPlayerTimer(playerName);
            // remove from list
            const index = gameState.playerList.indexOf(playerName);
            if (index > -1) {
                gameState.playerList.splice(index, 1);
            }
            delete gameState.players[socket.id];
            delete gameState.scores[playerName];
            delete playerTimers[playerName];

            // if there are still players, adjust current player index
            if (gameState.playerList.length > 0) {
                if (index <= gameState.currentPlayerIndex) {
                    gameState.currentPlayerIndex = gameState.currentPlayerIndex % gameState.playerList.length;
                }
                const newCurrentPlayer = gameState.playerList[gameState.currentPlayerIndex];
                startPlayerTimer(newCurrentPlayer);
            }

            // broadcast update state
            broadcastGameState();
            broadcastLeaderboard();
            broadcastPoolState();
        }
    });
});

http.listen(8080, () => {
    console.log('Server listening on 8080');
});

