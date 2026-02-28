const canvas = document.getElementById('pixel-canvas');
const ctx = canvas.getContext('2d');
const socket = io();

// State
let width = window.innerWidth;
let height = window.innerHeight;
let scale = 10;
let offsetX = 0;
let offsetY = 0;
let isPanning = false;
let startPanX = 0;
let startPanY = 0;
let selectedColor = '#FFFFFF';
let tool = 'brush';
let pixels = {};
let showGrid = false;

// Palette
const colors = [
    '#000000', '#FFFFFF', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#00FFFF', '#FF00FF',
    '#C0C0C0', '#808080', '#800000', '#808000', '#008000', '#800480', '#008080', '#000080',
    '#EB89B5', '#FEBBBB', '#F7E2E2', '#A4D4AE', '#6495ED', '#4B0082', '#FF4500', '#DA70D6',
    '#7FFF00', '#FFD700', '#40E0D0', '#FF69B4', '#CD5C5C', '#4682B4', '#D2691E', '#556B2F'
];

function initPalette() {
    const palette = document.getElementById('color-palette');
    colors.forEach(color => {
        const swatch = document.createElement('div');
        swatch.className = 'color-swatch';
        swatch.style.backgroundColor = color;
        swatch.onclick = () => {
            selectedColor = color;
            document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
            swatch.classList.add('active');
        };
        palette.appendChild(swatch);
    });
}

// Rendering
function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    draw();
}

function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;

    // Draw pixels
    for (const key in pixels) {
        const [x, y] = key.split(',').map(Number);
        ctx.fillStyle = pixels[key];
        ctx.fillRect(x * scale + offsetX, y * scale + offsetY, scale, scale);
    }

    // Draw grid
    if (showGrid && scale > 5) {
        ctx.strokeStyle = '#444';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (let x = offsetX % scale; x < width; x += scale) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (let y = offsetY % scale; y < height; y += scale) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
    }
}

// Input Handlers
canvas.onmousedown = (e) => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
        isPanning = true;
        startPanX = e.clientX - offsetX;
        startPanY = e.clientY - offsetY;
    } else if (e.button === 0) {
        placePixel(e.clientX, e.clientY);
    }
};

window.onmousemove = (e) => {
    if (isPanning) {
        offsetX = e.clientX - startPanX;
        offsetY = e.clientY - startPanY;
        draw();
    }
};

window.onmouseup = () => {
    isPanning = false;
};

canvas.onwheel = (e) => {
    e.preventDefault();
    const zoomSpeed = 1.1;
    const oldScale = scale;
    if (e.deltaY < 0) scale *= zoomSpeed;
    else scale /= zoomSpeed;

    scale = Math.max(1, Math.min(100, scale));

    const mouseX = e.clientX;
    const mouseY = e.clientY;
    offsetX = mouseX - (mouseX - offsetX) * (scale / oldScale);
    offsetY = mouseY - (mouseY - offsetY) * (scale / oldScale);

    draw();
};

// WASD Panning
window.onkeydown = (e) => {
    const step = 20;
    if (e.key.toLowerCase() === 'w') offsetY += step;
    if (e.key.toLowerCase() === 's') offsetY -= step;
    if (e.key.toLowerCase() === 'a') offsetX += step;
    if (e.key.toLowerCase() === 'd') offsetX -= step;
    draw();
};

function placePixel(clientX, clientY) {
    const centerX = Math.floor((clientX - offsetX) / scale);
    const centerY = Math.floor((clientY - offsetY) / scale);
    const color = tool === 'eraser' ? '#222222' : selectedColor;

    const token = localStorage.getItem('token');
    if (!token) {
        alert('Please login to place pixels!');
        return;
    }

    if (tool === 'brush') {
        const batch = [];
        const size = 3; // 3x3 brush
        for (let i = -1; i <= 1; i++) {
            for (let j = -1; j <= 1; j++) {
                batch.push({ x: centerX + i, y: centerY + j, color });
            }
        }
        socket.emit('place-pixel', batch.map(p => ({ ...p, token })));
    } else {
        socket.emit('place-pixel', { x: centerX, y: centerY, color, token });
    }
}

// Socket Events
socket.on('init-pixels', (data) => {
    pixels = data;
    draw();
});

socket.on('pixel-update', (data) => {
    pixels[`${data.x},${data.y}`] = data.color;
    draw();
    // Update local pixel count if it's the current user
    // For simplicity, we can fetch the user count or just increment it
    // But since the server sends the leaderboard, we can just wait for that
});

socket.on('leaderboard-update', (data) => {
    const list = document.getElementById('leaderboard');
    list.innerHTML = data.map(u => `<li>${u.username}: ${u.pixelCount}</li>`).join('');

    // Update personal pixel count
    const username = localStorage.getItem('username');
    const user = data.find(u => u.username === username);
    if (user) {
        document.getElementById('pixel-count').innerText = user.pixelCount;
    }
});

socket.on('admin-action', (data) => {
    alert(data.message);
});

socket.on('team-update', (data) => {
    document.getElementById('current-team').innerText = `Team: ${data.team}`;
});

// Auth Logic
const authModal = document.getElementById('auth-modal');
const loginBtn = document.getElementById('login-btn');
const closeBtn = document.getElementById('close-modal');

loginBtn.onclick = () => {
    if (localStorage.getItem('token')) {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        localStorage.removeItem('isAdmin');
        updateAuthUI();
    } else {
        authModal.classList.remove('hidden');
    }
};

closeBtn.onclick = () => authModal.classList.add('hidden');

document.getElementById('show-register').onclick = () => {
    document.getElementById('login-form').classList.add('hidden');
    document.getElementById('register-form').classList.remove('hidden');
};

document.getElementById('show-login').onclick = () => {
    document.getElementById('register-form').classList.add('hidden');
    document.getElementById('login-form').classList.remove('hidden');
};

document.getElementById('do-register').onclick = async () => {
    const username = document.getElementById('reg-user').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-pass').value;

    const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (res.ok) {
        alert('Registered! Please login.');
        document.getElementById('show-login').click();
    } else {
        alert(data.message);
    }
};

document.getElementById('do-login').onclick = async () => {
    const username = document.getElementById('login-user').value;
    const password = document.getElementById('login-pass').value;

    const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (res.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('username', data.username);
        localStorage.setItem('isAdmin', data.isAdmin);
        authModal.classList.add('hidden');
        updateAuthUI();
        socket.emit('get-leaderboard');
    } else {
        alert(data.message);
    }
};

function updateAuthUI() {
    const token = localStorage.getItem('token');
    const username = localStorage.getItem('username');
    const isAdmin = localStorage.getItem('isAdmin') === 'true';

    if (token) {
        loginBtn.innerText = `Logout (${username})`;
        if (isAdmin) document.getElementById('admin-panel').classList.remove('hidden');
    } else {
        loginBtn.innerText = 'Login';
        document.getElementById('admin-panel').classList.add('hidden');
    }
}

// Admin Actions
document.getElementById('snapshot-btn').onclick = () => {
    socket.emit('admin-take-snapshot', { token: localStorage.getItem('token') });
};

document.getElementById('ban-btn').onclick = () => {
    const targetUsername = document.getElementById('ban-username').value;
    socket.emit('admin-ban-user', { token: localStorage.getItem('token'), targetUsername });
};

document.getElementById('join-team-btn').onclick = () => {
    const teamName = document.getElementById('team-name').value;
    socket.emit('create-team', { token: localStorage.getItem('token'), teamName });
};

// Initial calls
updateAuthUI();
socket.emit('get-leaderboard');

// Tools
document.getElementById('brush-tool').onclick = () => {
    tool = 'brush';
    document.getElementById('brush-tool').classList.add('bg-blue-600');
    document.getElementById('eraser-tool').classList.remove('bg-blue-600');
};
document.getElementById('eraser-tool').onclick = () => {
    tool = 'eraser';
    document.getElementById('eraser-tool').classList.add('bg-blue-600');
    document.getElementById('brush-tool').classList.remove('bg-blue-600');
};
document.getElementById('grid-toggle').onclick = () => {
    showGrid = !showGrid;
    draw();
};
document.getElementById('custom-color').oninput = (e) => {
    selectedColor = e.target.value;
};

window.onresize = resize;
resize();
initPalette();
