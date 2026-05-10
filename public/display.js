

// game board create
function createBoard() {
    const board = document.getElementById('game-board');
    board.innerHTML='';

    for (let i = 0; i < 16; i++) {
        const cell = document.createElement('div');
        cell.className='cell';
        cell.dataset.index=i;

        cell.addEventListener('click', function(event) {
            console.log('click', i);
            const result = place(i);
            if (!result) {
                // 如果放置失败，阻止点击事件的默认行为
                event.preventDefault();
                event.stopPropagation();
            }
        });
        board.appendChild(cell);
    }
}



// pool create
function randomColors(count) {
    // predefined color pool
    const colorPool = ['red', 'orange','yellow','green','blue','purple','cyan','magenta','pink'];
    
    // shuffle the color pool
    const shuffled = [...colorPool].sort(() => Math.random() - 0.5);
    
    // return the first count colors in the shuffled pool
    return shuffled.slice(0, count);
}


function createblock(){

    const container= document.getElementById('shared-pool');
    if (!container) return;
    container.innerHTML='';

    // each column has 4 blocks in the same color
    const colors = randomColors(4);


    // each row has 4 blocks in the same shape - 使用 Fisher-Yates shuffle
    const shapesPool = [
        { symbol: '■', name: 'square' },
        { symbol: '●', name: 'circle' },
        { symbol: '▲', name: 'triangle' },
        { symbol: '★', name: 'star' }
    ];
    // Fisher-Yates shuffle
    for (let i = shapesPool.length - 1; i > 0; i--) {
        const randomIndex = Math.floor(Math.random() * (i + 1));
        [shapesPool[i], shapesPool[randomIndex]] = [shapesPool[randomIndex], shapesPool[i]];
    }

    let count = 0;
    for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 4; column++) {
            const block = document.createElement('div');
            block.className='pool-item';
            block.innerHTML=shapesPool[row].symbol;
            block.style.color=colors[column];
            // 设置data-index、data-shape和data-color属性
            block.dataset.index = count;
            block.dataset.shape = shapesPool[row].name;
            block.dataset.color = colors[column];
            block.dataset.used = 'false';
            container.appendChild(block);
            count++;
        }

    }
    console.log('Created', count, 'blocks in shared pool');

}
