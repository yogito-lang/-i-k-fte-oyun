const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const auth = require('./auth');

const PIXELS_FILE = path.join(__dirname, '../data/pixels.json');
const TEAMS_FILE = path.join(__dirname, '../data/teams.json');

// Initialize files
if (!fs.existsSync(PIXELS_FILE)) fs.writeFileSync(PIXELS_FILE, JSON.stringify({}));
if (!fs.existsSync(TEAMS_FILE)) fs.writeFileSync(TEAMS_FILE, JSON.stringify({}));

let pixels = JSON.parse(fs.readFileSync(PIXELS_FILE));
let teams = JSON.parse(fs.readFileSync(TEAMS_FILE));
let usersCache = auth.getUsers();

// Profanity filter (simple version)
const badWords = ['küfür1', 'küfür2']; // Add more words as needed
function filterProfanity(text) {
    let filtered = text;
    badWords.forEach(word => {
        const reg = new RegExp(word, 'gi');
        filtered = filtered.replace(reg, '***');
    });
    return filtered;
}

function savePixels() {
    fs.writeFile(PIXELS_FILE, JSON.stringify(pixels), (err) => {
        if (err) console.error('Error saving pixels:', err);
    });
}

function saveTeams() {
    fs.writeFile(TEAMS_FILE, JSON.stringify(teams, null, 2), (err) => {
        if (err) console.error('Error saving teams:', err);
    });
}

function saveUsersBatch() {
    auth.saveUsers(usersCache);
}

// Batch saves
setInterval(savePixels, 30000);
setInterval(saveUsersBatch, 60000);

module.exports = {
    filterProfanity,
    init: (io) => {
        io.on('connection', (socket) => {
            console.log('A user connected:', socket.id);

            socket.emit('init-pixels', pixels);

            socket.on('place-pixel', (data) => {
                const pixelData = Array.isArray(data) ? data : [data];
                if (pixelData.length === 0) return;

                const token = pixelData[0].token;

                try {
                    const decoded = jwt.verify(token, process.env.JWT_SECRET);
                    const username = decoded.username;

                    if (usersCache[username] && !usersCache[username].isBanned) {

                        pixelData.forEach(p => {
                            const key = `${p.x},${p.y}`;
                            pixels[key] = p.color || color;
                            io.emit('pixel-update', { x: p.x, y: p.y, color: p.color || color });
                        });

                        usersCache[username].pixelCount = (usersCache[username].pixelCount || 0) + pixelData.length;

                        io.emit('leaderboard-update', getLeaderboard(usersCache));
                    }
                } catch (err) {
                    // console.error('Invalid token or user not found');
                }
            });

            socket.on('get-leaderboard', () => {
                socket.emit('leaderboard-update', getLeaderboard(usersCache));
            });

            socket.on('disconnect', () => {
                console.log('User disconnected:', socket.id);
            });
        });
    },
    getPixels: () => pixels,
    setPixels: (newPixels) => { pixels = newPixels; savePixels(); }
};

function getLeaderboard(users) {
    return Object.values(users)
        .sort((a, b) => b.pixelCount - a.pixelCount)
        .slice(0, 10)
        .map(u => ({ username: u.username, pixelCount: u.pixelCount }));
}
