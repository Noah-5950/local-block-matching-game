
let players = [];
let currentPlayerName = '';
let currentTurnPlayer = null;
let boardData = Array(4).fill(null).map(() => Array(4).fill(null));
let currentHoldingBlock = null;
let currentHoldingBlockElement = null;
let scores = {};
let isDrawingBlock = false;
let isPlacingBlock = false;
let lastEliminationSuccess = false;
let lastEliminationPlayer = null;
let congratulationsShown = false;
let drawBlockScheduledForTurn = null;
// Socket.IO
let socket = null;

// initialize
function initGame(name) {
    currentPlayerName = name;
    if (!players.includes(name)) {
        players.push(name);
    }
    currentTurnPlayer = players[0];
    scores[name] = 0;
    updateScoreboardDisplay(scores);
    
    // wait for shared pool data
    // show tip message
    const tipDiv = document.querySelector('.tip');
    if (tipDiv) {
        tipDiv.innerHTML = `Connecting to server...`;
    }
    
    // try to connect to server
    if (typeof io !== 'undefined') {
        try {
            initSocket();
        } catch(e) {
            console.log('Socket connection failed, setting up local game mode');
            setupLocalGame();
        }
    } else {
        setupLocalGame();
    }
}

// local game
function setupLocalGame() {
    console.log('Setting up local game mode');
    createblock();
    if (!players.includes(currentPlayerName)) {
        players.push(currentPlayerName);
    }
    currentTurnPlayer = currentPlayerName;
    const tipDiv = document.querySelector('.tip');
    if (tipDiv) {
        tipDiv.innerHTML = `It is your turn, ${currentPlayerName}`;
    }
}

// initialize socket.io connection
function initSocket() {
    socket = io();
    
    socket.on('connect', () => {
        console.log('Connected to server');
        // join game
        socket.emit('player-join', currentPlayerName);
    });

    let gameStateReceivedCount = 0;
    socket.on('game-state', (gameState) => {
        gameStateReceivedCount++;
        console.log('=== Received game-state #' + gameStateReceivedCount + ' ===');
        // update player list
        if (gameState.playerList) {
            players = gameState.playerList;
        }
        // update current turn player
        if (gameState.currentPlayer) {
            // turn changed
            if (currentTurnPlayer !== gameState.currentPlayer) {
                console.log('>>> Turn changed from:', currentTurnPlayer, 'to:', gameState.currentPlayer);
                drawBlockScheduledForTurn = null;
            }
            currentTurnPlayer = gameState.currentPlayer;
        }
        // update board data
        if (gameState.boardData) {
            boardData = gameState.boardData;
            updateBoardDisplay(boardData);
        }
        // update scores
        if (gameState.scores) {
            scores = gameState.scores;
            updateScoreboardDisplay(scores);
        }
        // update shared pool
        console.log('poolBlocks in game-state:', gameState.poolBlocks);
        console.log('poolBlocks length:', gameState.poolBlocks ? gameState.poolBlocks.length : 'undefined');
        if (gameState.poolBlocks && gameState.poolBlocks.length > 0) {
            console.log('Updating pool display with server data, length:', gameState.poolBlocks.length);
            updatePoolDisplay(gameState.poolBlocks);
        }
        // reset placing block flag
        console.log('>>> game-state received, isPlacingBlock before reset:', isPlacingBlock);
        isPlacingBlock = false;
        console.log('>>> isPlacingBlock reset to false, currentHoldingBlock:', currentHoldingBlock);
        // show tip
        const tipDiv = document.querySelector('.tip');
        console.log('tipDiv:', tipDiv);
        if (tipDiv) {
            console.log('currentTurnPlayer:', currentTurnPlayer);
            console.log('currentPlayerName:', currentPlayerName);
            if (currentTurnPlayer === currentPlayerName) {
                tipDiv.innerHTML = 'It is your turn, ' + currentPlayerName;
                console.log('Setting tip to: It is your turn, ' + currentPlayerName);
                // draw block scheduled
                if (!currentHoldingBlock && drawBlockScheduledForTurn !== currentTurnPlayer) {
                    drawBlockScheduledForTurn = currentTurnPlayer;
                    console.log('Scheduling drawBlock for turn:', currentTurnPlayer);
                    setTimeout(() => {
                        console.log('setTimeout callback firing, currentHoldingBlock:', currentHoldingBlock);
                        drawBlock();
                    }, 100);
                }
            } else {
                if (!congratulationsShown) {
                    const tipDiv = document.querySelector('.tip');
                    if (tipDiv) {
                        tipDiv.innerHTML = 'Thank you! Next player\'s turn...';
                    }
                }
                // clear current holding block
                currentHoldingBlock = null;
                currentHoldingBlockElement = null;
                const patternDiv = document.getElementById('pattern');
                if (patternDiv) {
                    patternDiv.innerHTML = '';
                }
            }
                // reset flags
                lastEliminationSuccess = false;
                lastEliminationPlayer = null;
                congratulationsShown = false;
            }
    });
    
    socket.on('player-joined', (playerName) => {
        console.log(`Player joined: ${playerName}`);
    });
    
    socket.on('player-left', (data) => {
        const playerName = data.playerName || data;
        console.log(`Player left: ${playerName}`);
        // remove player
        const index = players.indexOf(playerName);
        if (index > -1) {
            players.splice(index, 1);
        }
    });

    socket.on('player-removed', () => {
        const tipDiv = document.querySelector('.tip');
        if (tipDiv) {
            tipDiv.innerHTML = 'Timeout, you have been removed.';
        }
    });
    
    socket.on('leaderboard-update', (leaderboard) => {
        updateLeaderboardDisplay(leaderboard);
    });

    socket.on('pool-state', (data) => {
        if (data.poolBlocks) {
            updatePoolDisplay(data.poolBlocks);
        }
    });

    socket.on('elimination-success', (data) => {
        lastEliminationSuccess = true;
        lastEliminationPlayer = data.playerName;
        const tipDiv = document.querySelector('.tip');
        if (data.playerName === currentPlayerName && tipDiv) {
            tipDiv.innerHTML = `Congratulations! You earn ${data.score} points.`;
            congratulationsShown = true;
        }
    });

    socket.on('board-cleared', (data) => {
        const tipDiv = document.querySelector('.tip');
        if (data.playerName === currentPlayerName && tipDiv) {
            tipDiv.innerHTML = `Congratulations! Board cleared! You earn ${data.score} points.`;
            congratulationsShown = true;
        }
    });
}

// draw block
function drawBlock() {
    console.log('>>> drawBlock ENTRY <<<');
    console.log('currentHoldingBlock:', currentHoldingBlock, 'isDrawingBlock:', isDrawingBlock);
    console.log('currentTurnPlayer:', currentTurnPlayer, 'currentPlayerName:', currentPlayerName);
    // check if it's current player's turn
    if (currentTurnPlayer !== currentPlayerName) {
        console.log('Not your turn, returning');
        return;
    }

    if (isDrawingBlock) {
        console.log('Already drawing block, returning');
        return;
    }

    isDrawingBlock = true;

    // draw from shared pool
    const pool = document.getElementById('shared-pool');
    console.log('Pool element:', pool, 'pool children count:', pool ? pool.children.length : 'N/A');
    if (!pool) {
        console.log('Pool not found');
        isDrawingBlock = false;
        return;
    }

    const blocks = pool.querySelectorAll('.pool-item:not([data-used="true"])');
    console.log('>>> Available blocks count:', blocks.length);
    if (blocks.length === 0) {
        console.log('No available blocks to draw');
        isDrawingBlock = false;
        return;
    }

    const randomIndex = Math.floor(Math.random() * blocks.length);
    const selectedBlock = blocks[randomIndex];
    console.log('Selected block index:', randomIndex, 'shape:', selectedBlock.dataset.shape, 'color:', selectedBlock.dataset.color);
    
    // record block
    currentHoldingBlock = {
        shape: selectedBlock.dataset.shape,
        color: selectedBlock.dataset.color
    };
    currentHoldingBlockElement = selectedBlock;
    
    // display block
    const patternDiv = document.getElementById('pattern');
    if (patternDiv) {
        patternDiv.innerHTML = '';
        const block = document.createElement('div');
        block.className = `block ${currentHoldingBlock.color} ${currentHoldingBlock.shape}`;
        patternDiv.appendChild(block);
    }
    
    // tip
    const tipDiv = document.querySelector('.tip');
    if (tipDiv) {
        tipDiv.innerHTML = `It is your turn, ${currentPlayerName}. <br> `;

        const blockElement = document.createElement('div');
        blockElement.className = `block ${currentHoldingBlock.color} ${currentHoldingBlock.shape}`;
        // style
        blockElement.style.display = 'inline-block';
        blockElement.style.marginLeft = '10px';
        blockElement.style.width = '60px';
        blockElement.style.height = '60px';
        blockElement.style.lineHeight = '60px';
        blockElement.style.textAlign = 'center';
        blockElement.style.fontSize = '60px';

        const shapes = {
            'square': '■',
            'circle': '●',
            'triangle': '▲',
            'star': '★'
        };
        blockElement.innerHTML = shapes[currentHoldingBlock.shape] || currentHoldingBlock.shape;
        blockElement.style.color = currentHoldingBlock.color;

        tipDiv.appendChild(blockElement);
    }
    
    // set opacity
    selectedBlock.style.opacity = '0.3';
    selectedBlock.dataset.used = 'true';

    // socket to server
    if (socket) {
        socket.emit('block-drawn', {
            shape: currentHoldingBlock.shape,
            color: currentHoldingBlock.color
        });
    }

    isDrawingBlock = false;
}

// place block
function place(cellIndex) {
    console.log('>>> place called, isPlacingBlock:', isPlacingBlock);
    // check player's turn
    if (currentTurnPlayer !== currentPlayerName) {
        console.log("It's not your turn!");
        return false;
    }

    // check if block is holding
    if (!currentHoldingBlock) {
        console.log("No block to place!");
        return false;
    }

    // check if block is placing
    if (isPlacingBlock) {
        console.log("Already placing block, please wait...");
        return false;
    }

    // check cell exists
    const cell = document.querySelector(`.cell[data-index="${cellIndex}"]`);
    if (!cell) {
        console.log("Cell not found");
        return false;
    }

    // check cell is occupied
    if (cell.classList.contains('occupied')) {
        console.log('Cell is occupied');
        return false;
    }

    isPlacingBlock = true;
    console.log('>>> isPlacingBlock set to true');
    
    // calculate cell row and column
    const row = Math.floor(cellIndex / 4);
    const col = cellIndex % 4;
    
    // save current block
    const blockToPlace = currentHoldingBlock;
    
    // remove current block
    currentHoldingBlock = null;
    currentHoldingBlockElement = null;
    const patternDiv = document.getElementById('pattern');
    if (patternDiv) {
        patternDiv.innerHTML = '';
    }
    
    // notify server to place block
    if (socket) {
        socket.emit('place-block', {
            row: row,
            col: col,
            block: blockToPlace,
            playerName: currentPlayerName
        });
        // notify server player action
        socket.emit('player-action');
        
        // clear current block
        currentHoldingBlock = null;
        isPlacingBlock = false;
        
        // reset draw block scheduled for next turn
        drawBlockScheduledForTurn = null;
    } else {
        // local mode: update board data
        boardData[row][col] = {
            shape: blockToPlace.shape,
            color: blockToPlace.color
        
        };


        // update board display
        cell.classList.add('occupied');
        cell.classList.add(blockToPlace.color);
        cell.classList.add(blockToPlace.shape);
        
        // check elimination
        const eliminatedBlocks = checkElimination();
        if (eliminatedBlocks.length > 0) {
            // calculate score
            const score = eliminatedBlocks.length;
            scores[currentPlayerName] = (scores[currentPlayerName] || 0) + score;
            updateScoreboardDisplay(scores);
            
            // display score info
            console.log(`Player ${currentPlayerName} eliminated ${score} blocks, earning ${score} points`);
            
            // eliminate blocks from board
            setTimeout(() => {
                eliminatedBlocks.forEach(({row, col}) => {
                    const cellIndex = row * 4 + col;
                    const cell = document.querySelector(`.cell[data-index="${cellIndex}"]`);
                    if (cell) {
                        cell.classList.remove('occupied');
                        cell.classList.remove(boardData[row][col].color);
                        cell.classList.remove(boardData[row][col].shape);
                    }
                    boardData[row][col] = null;
                });
                
                // shared pool
                restoreEliminatedBlocks();
                
                // check if isBoardFull()
                if (isBoardFull()) {
                    clearBoard();
                    restoreAllPoolBlocks();
                    console.log(`Player ${currentPlayerName} eliminated ${score} blocks, earning ${score} points`);
                }
                
                // switch player
                switchPlayer();
                isPlacingBlock = false;
            }, 500);
        } else {
            // check if isBoardFull()
            if (isBoardFull()) {
                clearBoard();
                
                restoreAllPoolBlocks();
                // add 16 points
                scores[currentPlayerName] = (scores[currentPlayerName] || 0) + 16;
                updateScoreboardDisplay(scores);
            }
            
            // switch player
            switchPlayer();
            isPlacingBlock = false;
        }
    }
    
    return true;
}

// check elimination
function checkElimination() {
    const eliminated = [];
    
    // check rows
    for (let row = 0; row < 4; row++) {
        const shapes = [];
        const colors = [];
        for (let col = 0; col < 4; col++) {
            if (boardData[row][col]) {
                shapes.push(boardData[row][col].shape);
                colors.push(boardData[row][col].color);
            } else {
                shapes.push(null);
                colors.push(null);
            }
        }
        
        // check shape elimination
        checkLineElimination(row, 0, 0, 1, shapes, eliminated);
        // check color elimination
        checkLineElimination(row, 0, 0, 1, colors, eliminated);
    }
    
    // check columns
    for (let col = 0; col < 4; col++) {
        const shapes = [];
        const colors = [];
        for (let row = 0; row < 4; row++) {
            if (boardData[row][col]) {
                shapes.push(boardData[row][col].shape);
                colors.push(boardData[row][col].color);
            } else {
                shapes.push(null);
                colors.push(null);
            }
        }
        
        // check shape elimination
        checkLineElimination(0, col, 1, 0, shapes, eliminated);
        // check color elimination
        checkLineElimination(0, col, 1, 0, colors, eliminated);
    }
    
    // check diagonals
    const diagonal1Shapes = [];
    const diagonal1Colors = [];
    const diagonal2Shapes = [];
    const diagonal2Colors = [];
    
    for (let i = 0; i < 4; i++) {
        if (boardData[i][i]) {
            diagonal1Shapes.push(boardData[i][i].shape);
            diagonal1Colors.push(boardData[i][i].color);
        } else {
            diagonal1Shapes.push(null);
            diagonal1Colors.push(null);
        }
        
        if (boardData[i][3 - i]) {
            diagonal2Shapes.push(boardData[i][3 - i].shape);
            diagonal2Colors.push(boardData[i][3 - i].color);
        } else {
            diagonal2Shapes.push(null);
            diagonal2Colors.push(null);
        }
    }
    
    // check diagonal1 shape elimination
    checkLineElimination(0, 0, 1, 1, diagonal1Shapes, eliminated);
    // check diagonal1 color elimination
    checkLineElimination(0, 0, 1, 1, diagonal1Colors, eliminated);
    // check diagonal2 shape elimination
    checkLineElimination(0, 3, 1, -1, diagonal2Shapes, eliminated);
    // check diagonal2 color elimination
    checkLineElimination(0, 3, 1, -1, diagonal2Colors, eliminated);
    
    return eliminated;
}

// check line elimination
function checkLineElimination(startRow, startCol, rowStep, colStep, values, eliminated) {
    let count = 1;
    let currentValue = values[0];
    let streakStartValue = currentValue;
    let streakStartIndex = 0;
    
    for (let i = 1; i < values.length; i++) {
        if (values[i] === currentValue && currentValue !== null) {
            count++;
        } else {
            if (count >= 3 && streakStartValue !== null) {
                for (let j = streakStartIndex; j < i; j++) {
                    const row = startRow + j * rowStep;
                    const col = startCol + j * colStep;
                    if (!eliminated.some(block => block.row === row && block.col === col)) {
                        eliminated.push({row, col});
                    }
                }
            }
            count = 1;
            streakStartIndex = i;
            streakStartValue = values[i];
            currentValue = values[i];
        }
    }
    
    if (count >= 3 && streakStartValue !== null) {
        for (let j = streakStartIndex; j < values.length; j++) {
            const row = startRow + j * rowStep;
            const col = startCol + j * colStep;
            if (!eliminated.some(block => block.row === row && block.col === col)) {
                eliminated.push({row, col});
            }
        }
    }
}

// restore eliminated blocks to shared pool
function restoreEliminatedBlocks() {
    const pool = document.getElementById('shared-pool');
    if (!pool) return;
    
    const blocks = pool.querySelectorAll('.pool-item[data-used="true"]');
    blocks.forEach(block => {
        block.style.opacity = '1';
        block.dataset.used = 'false';
    });
}

// restore all pool blocks
function restoreAllPoolBlocks() {
    const pool = document.getElementById('shared-pool');
    if (!pool) return;
    
    const blocks = pool.querySelectorAll('.pool-item');
    blocks.forEach(block => {
        block.style.opacity = '1';
        block.dataset.used = 'false';
    });
}

// check if board is full
function isBoardFull() {
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            if (boardData[row][col] === null) {
                return false;
            }
        }
    }
    return true;
}

// clear board
function clearBoard() {
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            const cellIndex = row * 4 + col;
            const cell = document.querySelector(`.cell[data-index="${cellIndex}"]`);
            if (cell) {
                cell.classList.remove('occupied');
                if (boardData[row][col]) {
                    cell.classList.remove(boardData[row][col].color);
                    cell.classList.remove(boardData[row][col].shape);
                }
            }
            boardData[row][col] = null;
        }
    }
}

// switch player
function switchPlayer() {
    // show thank you message
    const tipDiv = document.querySelector('.tip');
    if (tipDiv) {
        tipDiv.innerHTML = `Thank you! Next player's turn...`;
    }
    
    // reset draw block scheduled flag for turn
    drawBlockScheduledForTurn = null;
    
    // delay switch to next player
    setTimeout(() => {
        // switch to next player
        const currentIndex = players.indexOf(currentTurnPlayer);
        const nextIndex = (currentIndex + 1) % players.length;
        currentTurnPlayer = players[nextIndex];
        
        // show tip message
        const tipDiv = document.querySelector('.tip');
        if (tipDiv) {
            tipDiv.innerHTML = `It is your turn, ${currentTurnPlayer}`;
        }
        
        // if current player is turn, draw block
        if (currentTurnPlayer === currentPlayerName) {
            drawBlock();
        }
    }, 1000);
}

// update board display
function updateBoardDisplay(board) {
    console.log('updateBoardDisplay called with board:', board);
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            const cellIndex = row * 4 + col;
            console.log('Processing cellIndex:', cellIndex);
            // directly use CSS selector to select the cell element
            const cell = document.querySelector('.cell[data-index="' + cellIndex + '"]');
            if (cell) {
                console.log('Found cell for cellIndex:', cellIndex);
                // remove all possible color classes and shape classes
                cell.classList.remove(
                    'occupied', 
                    'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'cyan', 'magenta', 'pink',
                    'triangle', 'circle', 'square', 'star'
                );
                if (board[row][col]) {
                    console.log('Adding classes to cell:', 'occupied', board[row][col].color, board[row][col].shape);
                    // add occupied class first
                    cell.classList.add('occupied');
                    // then add color class
                    cell.classList.add(board[row][col].color);
                    // finally add shape class
                    cell.classList.add(board[row][col].shape);
                    // set cell content to block symbol
                    const shapes = {
                        'square': '■',
                        'circle': '●',
                        'triangle': '▲',
                        'star': '★'
                    };
                    cell.innerHTML = shapes[board[row][col].shape] || board[row][col].shape;
                    // set cell color
                    cell.style.color = board[row][col].color;
                } else {
                    // clear cell content
                    cell.innerHTML = '';
                }
            } else {
                console.log('Cell not found for cellIndex:', cellIndex);
            }
        }
    }
}

// update shared pool display
function updatePoolDisplay(poolBlocks) {
    const pool = document.getElementById('shared-pool');
    if (!pool) return;
    console.log('=== updatePoolDisplay called ===');
    console.log('Received poolBlocks length:', poolBlocks ? poolBlocks.length : 'undefined');

    // if poolBlocks is empty, do nothing
    if (!poolBlocks || poolBlocks.length === 0) return;

    // get existing block elements
    const existingBlocks = pool.querySelectorAll('.pool-item');

    // create a map to store block elements by index property
    const blockIndexMap = new Map();
    existingBlocks.forEach((blockElement) => {
        const blockIndex = parseInt(blockElement.dataset.index);
        if (!isNaN(blockIndex)) {
            blockIndexMap.set(blockIndex, blockElement);
        }
    });

    // clear pool display
    pool.innerHTML = '';

    // recreate/add elements based on poolBlocks
    poolBlocks.forEach((block) => {
        let blockElement = blockIndexMap.get(block.index);

        if (!blockElement) {
            // create new element if not found in map
            blockElement = document.createElement('div');
        }

        // update data attributes and styles
        blockElement.dataset.index = block.index;
        blockElement.dataset.color = block.color;
        blockElement.dataset.shape = block.shape;
        blockElement.dataset.used = block.used ? 'true' : 'false';
        blockElement.style.opacity = block.used ? '0.3' : '1';

        // update class name (color and shape)
        blockElement.className = `pool-item ${block.color} ${block.shape}`;
        blockElement.innerHTML = block.symbol || block.shape;
        blockElement.style.color = block.color;

        // append element to pool display
        pool.appendChild(blockElement);
    });
}

// update scoreboard display
function updateScoreboardDisplay(scores) {
    const scoreboard = document.getElementById('scoreboard');
    if (!scoreboard) return;
    
    scoreboard.innerHTML = '';
    Object.entries(scores).forEach(([player, score]) => {
        const scoreItem = document.createElement('div');
        scoreItem.className = 'score-item';
        scoreItem.innerHTML = `${player}: ${score}`;
        scoreboard.appendChild(scoreItem);
    });
}

// update leaderboard display
function updateLeaderboardDisplay(leaderboard) {
    const allUl = document.querySelectorAll('ul');
    let leaderboardElement = null;
    for (const ul of allUl) {
        const parent = ul.parentElement;
        if (parent && parent.previousElementSibling && 
            (parent.previousElementSibling.textContent.trim() === 'rank' || 
             parent.previousElementSibling.textContent.trim() === 'Player list')) {
            leaderboardElement = ul;
            break;
        }
    }
    if (!leaderboardElement) return;
    
    leaderboardElement.innerHTML = '';
    leaderboard.forEach((player, index) => {
        const leaderboardItem = document.createElement('li');
        leaderboardItem.innerHTML = `${index + 1}. ${player.name}: ${player.score}`;
        // add styles to leaderboard item
        leaderboardItem.style.padding = '5px';
        leaderboardItem.style.margin = '5px 0';
        leaderboardItem.style.borderRadius = '5px';
        
        leaderboardItem.style.fontWeight = 'bold';
        leaderboardItem.style.textAlign = 'center';
        leaderboardElement.appendChild(leaderboardItem);
    });
}
