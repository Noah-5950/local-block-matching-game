Overview
Website Structure
There are three pages of my website. They all follow a same style consistently, using the same navigation, footer and background color. Moreover, they all have a similar grid layout, which displays the content like card components. All html and css files have passed the validation, and no errors and warnings are found.

Introduction: a brief personal introduction of study, private interests, a picture and an overview of the assignment.
About: more details about myself, including courses, professional interests, the topic that I am interested in, and an important project I have done, with decoration and making it similar to a magazine and more attractive.
Gameapplication: a local multiplayer block puzzle game, with a player list, a game board with 4x4 cells, and a shared pool.

How to run
1. Place the provided package.json into the root directory of the project.
2. Open terminal and then use cd to enter the root directory of the project.
3. Enter npm install.
4. After installing, enter npm start to start the server.
5. Open localhost:8080 in a browser to access the website.
Additionally: I noticed that assignment required us to name the main javascript file as server.js. But I found in the package.json, the main is index.js and defines the NPM lifecycle scripts "start" and "test", where the "start" script specifies the entry file for Node.js as index.js. So, I named the main javascript file as index.js. Also, I uploaded a demo video.

Communication
About communication between the server and the client, socket.io is used to enable real-time communication between the server and the client. And logic is implemented in the client side, with client side only responsible for rendering the game interface and handling user input. The specific logic chain is as follows:

1. socket.io connection
client: uses socket.io to connect to server.
server: listen connection event.

2.player join
client sends socket.emit('player-join', playerName).
server adds player to playerList, then broadcast io.emit('game-state').
client receives game state, and update playerList and board data.

3.player left or removed
Player left: On disconnect, server broadcasts io.emit('player-left', playerName) to other clients.
Removed: when a client is timeout, the server sends io.to(socketId).emit('player-removed') only to that player.

4. game logic
a. round starting, draw block
server broadcasts game-state, including currentPlayer.
client checks if it is current player's turn, if yes, calls drawBlock() to draw a block automatically, marks it as used, and uses socket.emit("block-drawn").
server updates used=true in poolBlocks, then broadcasts pool-state to all clients.

b. place block
client: After player clicks,
  (1) calls place(cellIndex),
  (2) sends socket.emit('place-block', {row, col, block,playerName})
  (3) sends socket.emit('player-action') to reset timer.

server: Receiving place-block event,
  (1) checks if it is current player's turn.
  (2) if yes, updates boardData[row][col] to set block placed.
  (3) calls checkElimination() to check if there is any elimination. If yes, updates scores, updates used=false in poolBlocks, updates boardData, then broadcasts elimination-success.
  (4) calls isBoardFull() to check if the board is full. If yes, updates scores, plusing 16 points, clears up boardData, updates used=false for all blocks, then broadcasts which player gets 16 points.
  (5) Switches player using currentPlayerIndex()
  (6) Stops timer.
  (7) Broadcasts final state to all clients by broadcastGameState(), io.emit('game-state')

client: Receiving game-state event, updates displaying of gameboard, playerList, scores, and shared pool. If it is current player's turn, start a new round.

Reflection
I can design html and build a working offline single-player version with complete functions of drawing, placing, eliminations, and calculating scores almost by myself. However, I am not proficient in handling asynchronous operations and multiplayer communication. Though I learned a lot basic concepts like asynchronous operations, callbacks, it is hard for me to apply them in real projects. And I still need to practice more on using socket.io to handle communication between clients and server.

Detailing challenges faced
When I started adding multiplayer logic, I found it is too complex for me. Specifically, different players saw different game states, sometimes two players could act at the same time, and after switching turns the next player couldn't draw a block. After implementing timeout function, sometimes two blocks are drew at the start of their turn. To solve these problems, I searched a lot technological documents and videos, and learnt from AI tools about the framework.

Lessons learned
From this project, I learned that single-player and multiplayer development are very different. Multiplayer requires careful state management on the server and clear communication with clients. I found that designing a clear logic train by drawing a simple diagram or writing pseudo-code helps me understand and code. As for this project, I have known the mechanism of broadcast and emit logic establishing on socket.io.

References
HTML: https://www.w3schools.com/html/html_links.asp
CSS: https://www.w3schools.com/cssref/pr_class_display.php
Socket.io: https://socket.io/how-to/build-a-basic-client
Gomoku logic: https://www.bilibili.com/video/BV1w7411x7qm?spm_id_from=333.788.videopod.episodes&vd_source=113b1bf942d34a608d5658571fdfb56b&p=2
Bootstrap: https://getbootstrap.com/
AI Tools used
I used DeepSeek to help with small functions during single-player development (e.g., restoreEliminatedBlocks()). For the multiplayer part, I used TRAE integrated AI assistant to help debug state synchronization, turn switching, and timeout timer conflicts. TRAE also suggested the server-authoritative architecture and helped rewrite parts of the code.
