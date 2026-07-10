const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const coinsEl = document.getElementById('coins');
const heartsEl = document.getElementById('hearts');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');
const startBtn = document.getElementById('start-btn');
const muteBtn = document.getElementById('mute-btn');
const bgMusic = document.getElementById('bg-music');

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const GRAVITY = 0.58;
const PLAYER_X = 180;
const BASE_SPEED = 3.2;
const SPEED_GROWTH = 0.0011;
const PLATFORM_HEIGHT = 40;
const PLATFORM_TOP_HEIGHT = 20;
const PLAYER_WIDTH = 60;
const PLAYER_HEIGHT = 74;
const ENEMY_WIDTH = 60;
const ENEMY_HEIGHT = 42;
const COIN_SIZE = 32;
const FRUIT_SIZE = 38;

const assets = {
    knight: 'knight.png',
    slimeGreen: 'slime_green.png',
    slimePurple: 'slime_purple.png',
    coin: 'coin.png',
    fruit: 'fruit.png',
    platforms: 'platforms.png',
    jumpSound: 'jump.wav',
    coinSound: 'coin.wav',
    hurtSound: 'hurt.wav',
    explosionSound: 'explosion.wav',
    powerSound: 'power_up.wav'
};

const images = {};
const sfx = {};

let assetsReady = false;
let musicEnabled = true;
let gameStarted = false;
let gameOver = false;
let score = 0;
let coins = 0;
let hearts = 3;
let distance = 0;
let speed = BASE_SPEED;
let bestDistance = 0;
let lastTime = 0;
let frameTick = 0;
let platformTheme = 0;
let missingAssets = [];

let jumpQueued = false;

let player;
let platforms = [];
let enemies = [];
let collectibles = [];
let particles = [];
let clouds = [];

function createImage(src) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
            missingAssets.push(src);
            resolve(null);
        };
        img.src = src;
    });
}

async function loadAssets() {
    const entries = await Promise.all([
        createImage(assets.knight),
        createImage(assets.slimeGreen),
        createImage(assets.slimePurple),
        createImage(assets.coin),
        createImage(assets.fruit),
        createImage(assets.platforms)
    ]);

    images.knight = entries[0];
    images.slimeGreen = entries[1];
    images.slimePurple = entries[2];
    images.coin = entries[3];
    images.fruit = entries[4];
    images.platforms = entries[5];

    sfx.jump = new Audio(assets.jumpSound);
    sfx.coin = new Audio(assets.coinSound);
    sfx.hurt = new Audio(assets.hurtSound);
    sfx.explosion = new Audio(assets.explosionSound);
    sfx.power = new Audio(assets.powerSound);

    Object.values(sfx).forEach((sound) => {
        sound.preload = 'auto';
        sound.volume = 0.4;
    });

    assetsReady = true;
}

function playSound(name, volume = 0.4) {
    const base = sfx[name];
    if (!base) return;

    const sound = base.cloneNode();
    sound.volume = volume;
    sound.play().catch(() => {});
}

function updateHud() {
    scoreEl.textContent = Math.floor(score);
    coinsEl.textContent = coins;
    heartsEl.textContent = hearts;
}

function resetRun() {
    score = 0;
    coins = 0;
    hearts = 3;
    distance = 0;
    speed = BASE_SPEED;
    frameTick = 0;
    platformTheme = Math.floor(Math.random() * 4);

    player = {
        x: PLAYER_X,
        y: 230,
        width: PLAYER_WIDTH,
        height: PLAYER_HEIGHT,
        vy: 0,
        grounded: false,
        jumpsLeft: 2,
        coyoteFrames: 0,
        invuln: 0,
        bounce: 0,
        facing: 1
    };

    platforms = [];
    enemies = [];
    collectibles = [];
    particles = [];
    clouds = [];

    createStartPlatforms();
    seedClouds();
    updateHud();
}

function seedClouds() {
    for (let i = 0; i < 7; i++) {
        clouds.push({
            x: Math.random() * WIDTH,
            y: 50 + Math.random() * 170,
            size: 40 + Math.random() * 70,
            speedFactor: 0.2 + Math.random() * 0.45
        });
    }
}

function createStartPlatforms() {
    const startSet = [
        { x: -120, y: 408, width: 320, height: PLATFORM_HEIGHT },
        { x: 210, y: 354, width: 210, height: PLATFORM_HEIGHT },
        { x: 470, y: 304, width: 220, height: PLATFORM_HEIGHT },
        { x: 760, y: 342, width: 220, height: PLATFORM_HEIGHT }
    ];

    startSet.forEach((platform) => {
        platforms.push({ ...platform, theme: platformTheme });
    });

    collectibles.push({ x: 545, y: 232, type: 'coin', frame: 0, pulse: 0 });
    collectibles.push({ x: 838, y: 264, type: 'fruit', frame: 0, pulse: 0 });

    enemies.push({
        x: 825,
        y: 300,
        width: ENEMY_WIDTH,
        height: ENEMY_HEIGHT,
        sheet: 'slimeGreen',
        frame: 0,
        pulse: 0.5
    });
}

function startRun() {
    if (!assetsReady) return;

    resetRun();
    gameStarted = true;
    gameOver = false;
    overlay.classList.add('hidden');
    startBtn.textContent = 'Restart';
    tryStartMusic();
}

function endRun() {
    gameOver = true;
    gameStarted = false;
    bestDistance = Math.max(bestDistance, Math.floor(distance));
    overlayTitle.textContent = 'Run Over';
    overlayText.textContent = `You made it ${Math.floor(distance)}m, scored ${Math.floor(score)}, and grabbed ${coins} coins. Best distance: ${bestDistance}m.`;
    overlay.classList.remove('hidden');
}

function tryStartMusic() {
    if (!musicEnabled) return;
    bgMusic.volume = 0.35;
    bgMusic.play().catch(() => {});
}

function toggleMusic() {
    musicEnabled = !musicEnabled;
    muteBtn.textContent = `Music: ${musicEnabled ? 'On' : 'Off'}`;
    if (musicEnabled) {
        tryStartMusic();
    } else {
        bgMusic.pause();
    }
}

function queueJump() {
    jumpQueued = true;
    if (!gameStarted && !gameOver && assetsReady) {
        startRun();
    }
}

function performJump() {
    if (player.grounded || player.coyoteFrames > 0) {
        player.vy = -11.8;
        player.grounded = false;
        player.coyoteFrames = 0;
        player.jumpsLeft = 1;
        playSound('jump', 0.35);
        spawnDust(player.x + 8, player.y + player.height - 4, '#d9efff', 8);
        return true;
    }

    if (player.jumpsLeft > 0) {
        player.vy = -10.4;
        player.jumpsLeft -= 1;
        playSound('power', 0.32);
        spawnDust(player.x + 16, player.y + player.height / 2, '#ffe29a', 10);
        return true;
    }

    return false;
}

function updateGame() {
    frameTick += 1;
    speed += SPEED_GROWTH;
    distance += speed * 0.12;
    score = distance * 2.5 + coins * 18;

    if (jumpQueued) {
        performJump();
        jumpQueued = false;
    }

    const prevBottom = player.y + player.height;
    player.vy += GRAVITY;
    player.y += player.vy;
    player.grounded = false;

    if (player.invuln > 0) {
        player.invuln -= 1;
    }

    platforms.forEach((platform) => {
        platform.x -= speed;

        if (
            player.vy >= 0 &&
            player.x + player.width > platform.x + 10 &&
            player.x < platform.x + platform.width - 10 &&
            prevBottom <= platform.y + 14 &&
            player.y + player.height >= platform.y
        ) {
            player.y = platform.y - player.height;
            player.vy = 0;
            player.grounded = true;
            player.jumpsLeft = 1;
            player.coyoteFrames = 6;
        }
    });

    if (!player.grounded && player.coyoteFrames > 0) {
        player.coyoteFrames -= 1;
    }

    updateClouds();
    updateEnemies(prevBottom);
    updateCollectibles();
    updateParticles();
    cleanupWorld();
    generateWorld();

    if (player.y > HEIGHT + 120) {
        takeDamage(true);
    }

    updateHud();
}

function updateClouds() {
    clouds.forEach((cloud) => {
        cloud.x -= speed * cloud.speedFactor;
        if (cloud.x + cloud.size * 1.8 < 0) {
            cloud.x = WIDTH + Math.random() * 140;
            cloud.y = 50 + Math.random() * 170;
            cloud.size = 40 + Math.random() * 70;
            cloud.speedFactor = 0.2 + Math.random() * 0.45;
        }
    });
}

function updateEnemies(prevBottom) {
    enemies.forEach((enemy) => {
        enemy.x -= speed + Math.sin(frameTick * 0.02 + enemy.pulse) * 0.35;
        enemy.frame += 0.12;

        if (
            rectsOverlap(player.x + 5, player.y + 4, player.width - 10, player.height - 6,
            enemy.x + 4, enemy.y + 4, enemy.width - 8, enemy.height - 2)
        ) {
            const stomp = player.vy > 2 && prevBottom <= enemy.y + 10;
            if (stomp) {
                enemy.dead = true;
                player.vy = -9.2;
                score += 45;
                playSound('explosion', 0.28);
                spawnDust(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, '#8cf29a', 14);
            } else {
                takeDamage(false);
            }
        }
    });
}

function updateCollectibles() {
    collectibles.forEach((item) => {
        item.x -= speed;
        item.pulse += 0.08;
        item.frame += item.type === 'coin' ? 0.2 : 0.12;

        const size = item.type === 'coin' ? COIN_SIZE : FRUIT_SIZE;
        if (rectsOverlap(player.x + 6, player.y + 6, player.width - 12, player.height - 12, item.x, item.y, size, size)) {
            item.collected = true;

            if (item.type === 'coin') {
                coins += 1;
                score += 18;
                playSound('coin', 0.35);
                spawnDust(item.x + size / 2, item.y + size / 2, '#ffe083', 10);
            } else {
                hearts = Math.min(5, hearts + 1);
                score += 60;
                playSound('power', 0.38);
                spawnDust(item.x + size / 2, item.y + size / 2, '#ff90c2', 14);
            }
        }
    });
}

function updateParticles() {
    particles.forEach((particle) => {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += 0.08;
        particle.life -= 1;
        particle.alpha = particle.life / particle.maxLife;
    });
}

function cleanupWorld() {
    platforms = platforms.filter((platform) => platform.x + platform.width > -120);
    enemies = enemies.filter((enemy) => !enemy.dead && enemy.x + enemy.width > -80);
    collectibles = collectibles.filter((item) => !item.collected && item.x > -60);
    particles = particles.filter((particle) => particle.life > 0);
}

function generateWorld() {
    let lastPlatform = platforms[platforms.length - 1];
    while (lastPlatform && lastPlatform.x + lastPlatform.width < WIDTH + 260) {
        const width = 170 + Math.random() * 180;
        const gap = 88 + Math.random() * 105;
        const yShift = (Math.random() - 0.5) * 90;
        const nextY = clamp(lastPlatform.y + yShift, 230, 420);
        const nextPlatform = {
            x: lastPlatform.x + lastPlatform.width + gap,
            y: nextY,
            width,
            height: PLATFORM_HEIGHT,
            theme: Math.floor(Math.random() * 4)
        };

        platforms.push(nextPlatform);

        const coinCount = 2 + Math.floor(Math.random() * 4);
        const coinStart = nextPlatform.x + 26;
        const coinSpacing = Math.min(46, (nextPlatform.width - 52) / Math.max(coinCount, 1));
        for (let i = 0; i < coinCount; i++) {
            collectibles.push({
                x: coinStart + i * coinSpacing,
                y: nextPlatform.y - 58 - Math.sin(i / Math.max(coinCount - 1, 1) * Math.PI) * 28,
                type: 'coin',
                frame: Math.random() * 10,
                pulse: Math.random() * Math.PI
            });
        }

        if (Math.random() < 0.24) {
            collectibles.push({
                x: nextPlatform.x + nextPlatform.width / 2 - FRUIT_SIZE / 2,
                y: nextPlatform.y - 102,
                type: 'fruit',
                frame: 0,
                pulse: 0
            });
        }

        if (nextPlatform.width > 180 && Math.random() < 0.58) {
            enemies.push({
                x: nextPlatform.x + 34 + Math.random() * (nextPlatform.width - 100),
                y: nextPlatform.y - 34,
                width: ENEMY_WIDTH,
                height: ENEMY_HEIGHT,
                sheet: Math.random() < 0.5 ? 'slimeGreen' : 'slimePurple',
                frame: Math.random() * 4,
                pulse: Math.random() * Math.PI * 2
            });
        }

        lastPlatform = nextPlatform;
    }
}

function takeDamage(fromFall) {
    if (player.invuln > 0 && !fromFall) return;

    hearts -= 1;
    playSound('hurt', 0.34);
    spawnDust(player.x + player.width / 2, player.y + player.height / 2, '#ff8d8d', 16);

    if (hearts <= 0 || fromFall) {
        hearts = 0;
        updateHud();
        endRun();
        return;
    }

    player.invuln = 90;
    player.vy = -7.4;
    player.y = Math.max(80, player.y - 24);
}

function spawnDust(x, y, color, amount) {
    for (let i = 0; i < amount; i++) {
        particles.push({
            x,
            y,
            vx: (Math.random() - 0.5) * 3.6,
            vy: -Math.random() * 2.4 - 0.3,
            life: 18 + Math.random() * 18,
            maxLife: 28,
            alpha: 1,
            radius: 2 + Math.random() * 4,
            color
        });
    }
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function draw() {
    drawSky();
    drawClouds();
    drawFarHills();
    drawPlatforms();
    drawCollectibles();
    drawEnemies();
    drawPlayer();
    drawParticles();
    drawForeground();
}

function drawSky() {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, '#8ed0ff');
    sky.addColorStop(0.58, '#b6ebff');
    sky.addColorStop(0.581, '#a7dd87');
    sky.addColorStop(1, '#6aaf5d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const sunX = WIDTH - 140;
    const sunY = 92;
    const glow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 70);
    glow.addColorStop(0, 'rgba(255,245,190,0.95)');
    glow.addColorStop(1, 'rgba(255,245,190,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 72, 0, Math.PI * 2);
    ctx.fill();
}

function drawClouds() {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    clouds.forEach((cloud) => {
        ctx.beginPath();
        ctx.arc(cloud.x, cloud.y, cloud.size * 0.35, 0, Math.PI * 2);
        ctx.arc(cloud.x + cloud.size * 0.32, cloud.y - cloud.size * 0.12, cloud.size * 0.28, 0, Math.PI * 2);
        ctx.arc(cloud.x + cloud.size * 0.62, cloud.y, cloud.size * 0.25, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawFarHills() {
    ctx.fillStyle = 'rgba(70, 125, 115, 0.24)';
    for (let i = 0; i < 5; i++) {
        const x = (i * 240) - ((distance * 0.3) % 240) - 70;
        ctx.beginPath();
        ctx.moveTo(x, 360);
        ctx.quadraticCurveTo(x + 80, 260, x + 170, 360);
        ctx.closePath();
        ctx.fill();
    }
}

function drawPlatforms() {
    platforms.forEach((platform) => {
        const topY = platform.theme * 16;
        drawPlatformStrip(platform.x, platform.y, platform.width, PLATFORM_TOP_HEIGHT, 0, topY);
        drawPlatformStrip(platform.x, platform.y + PLATFORM_TOP_HEIGHT, platform.width, platform.height - PLATFORM_TOP_HEIGHT, 0, topY + 16);
    });
}

function drawPlatformStrip(x, y, width, height, sx, sy) {
    if (!images.platforms) {
        ctx.fillStyle = sy === 0 || sy % 32 === 0 ? '#c8925b' : '#f2c14c';
        ctx.fillRect(x, y, width, height);
        return;
    }

    const tileWidth = 16;
    const tileCount = Math.ceil(width / tileWidth);
    for (let i = 0; i < tileCount; i++) {
        const drawWidth = i === tileCount - 1 ? width - i * tileWidth : tileWidth;
        ctx.drawImage(images.platforms, sx, sy, 16, 16, x + i * tileWidth, y, drawWidth, height);
    }
}

function drawCollectibles() {
    collectibles.forEach((item) => {
        const bob = Math.sin(item.pulse) * 4;

        if (item.type === 'coin') {
            if (images.coin) {
                const frame = Math.floor(item.frame) % 12;
                ctx.drawImage(images.coin, frame * 16, 0, 16, 16, item.x, item.y + bob, COIN_SIZE, COIN_SIZE);
            } else {
                ctx.fillStyle = '#ffd166';
                ctx.beginPath();
                ctx.arc(item.x + COIN_SIZE / 2, item.y + bob + COIN_SIZE / 2, COIN_SIZE / 2, 0, Math.PI * 2);
                ctx.fill();
            }
        } else {
            if (images.fruit) {
                const frame = Math.floor(item.frame) % 8;
                ctx.drawImage(images.fruit, frame * 8, 0, 8, 8, item.x, item.y + bob, FRUIT_SIZE, FRUIT_SIZE);
            } else {
                ctx.fillStyle = '#ff5d8f';
                ctx.fillRect(item.x, item.y + bob, FRUIT_SIZE, FRUIT_SIZE);
            }
        }
    });
}

function drawEnemies() {
    enemies.forEach((enemy) => {
        const sprite = images[enemy.sheet];
        if (sprite) {
            const frame = Math.floor(enemy.frame) % 4;
            ctx.drawImage(sprite, frame * 24, 0, 24, 18, enemy.x, enemy.y, enemy.width, enemy.height);
        } else {
            ctx.fillStyle = enemy.sheet === 'slimeGreen' ? '#7ae582' : '#a78bfa';
            ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);
        }
    });
}

function drawPlayer() {
    if (!player) return;

    ctx.save();

    if (player.invuln > 0 && Math.floor(player.invuln / 5) % 2 === 0) {
        ctx.globalAlpha = 0.4;
    }

    const idleFrame = Math.floor(frameTick / 10) % 4;
    const sx = idleFrame * 32;
    const sy = 0;
    const squash = player.grounded ? Math.sin(frameTick * 0.1) * 1.5 : 0;

    if (images.knight) {
        ctx.drawImage(
            images.knight,
            sx,
            sy,
            32,
            32,
            player.x,
            player.y + squash,
            player.width,
            player.height
        );
    } else {
        ctx.fillStyle = '#e8f1ff';
        ctx.fillRect(player.x, player.y + squash, player.width, player.height);
    }

    ctx.restore();
}

function drawParticles() {
    particles.forEach((particle) => {
        ctx.globalAlpha = particle.alpha;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
}

function drawForeground() {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 0, WIDTH, 6);
}

function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    lastTime = timestamp;

    if (assetsReady && gameStarted && !gameOver) {
        updateGame();
    }

    draw();
    requestAnimationFrame(loop);
}

function showLoadingState() {
    overlayTitle.textContent = 'Loading...';
    overlayText.textContent = 'Preparing sprites, sounds, and the endless skyway.';
    startBtn.disabled = true;
}

function showReadyState() {
    overlayTitle.textContent = 'Sky Knight Rush';
    overlayText.textContent = 'Leap across endless floating platforms, stomp slimes, grab coins, and survive as long as you can.';
    startBtn.disabled = false;
}

function setupEvents() {
    startBtn.addEventListener('click', startRun);
    muteBtn.addEventListener('click', toggleMusic);

    window.addEventListener('keydown', (event) => {
        if (['Space', 'ArrowUp', 'KeyW'].includes(event.code)) {
            event.preventDefault();
            queueJump();
        }

        if (event.code === 'Enter' && gameOver) {
            startRun();
        }
    });

    canvas.addEventListener('mousedown', () => queueJump());
    canvas.addEventListener('touchstart', (event) => {
        event.preventDefault();
        queueJump();
    }, { passive: false });

    document.addEventListener('pointerdown', () => {
        if (musicEnabled) {
            tryStartMusic();
        }
    }, { once: true });
}

showLoadingState();
setupEvents();

loadAssets()
    .then(() => {
        showReadyState();
        if (missingAssets.length > 0) {
            console.warn('Missing assets:', missingAssets);
            overlayText.textContent = 'Some assets failed to load on this device, but the run can still start.';
        }
        resetRun();
    });

requestAnimationFrame(loop);
