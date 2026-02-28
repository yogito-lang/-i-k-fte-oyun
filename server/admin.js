const fs = require('fs');
const path = require('path');
const auth = require('./auth');
const game = require('./game');

const SNAPSHOTS_DIR = path.join(__dirname, '../data/snapshots');

if (!fs.existsSync(SNAPSHOTS_DIR)) {
    fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
}

module.exports = {
    init: (io) => {
        io.on('connection', (socket) => {
            socket.on('admin-ban-user', (data) => {
                const { token, targetUsername } = data;
                if (isAdmin(token)) {
                    const users = auth.getUsers();
                    if (users[targetUsername]) {
                        users[targetUsername].isBanned = true;
                        auth.saveUsers(users);
                        io.emit('admin-action', { message: `User ${targetUsername} has been banned.` });
                    }
                }
            });

            socket.on('admin-take-snapshot', (data) => {
                const { token } = data;
                if (isAdmin(token)) {
                    const pixels = game.getPixels();
                    const filename = `snapshot_${Date.now()}.json`;
                    fs.writeFileSync(path.join(SNAPSHOTS_DIR, filename), JSON.stringify(pixels));
                    socket.emit('admin-action', { message: `Snapshot saved as ${filename}` });
                }
            });

            // Team logic
            socket.on('create-team', (data) => {
                let { token, teamName } = data;
                try {
                    const decoded = auth.verifyToken(token);
                    const users = auth.getUsers();
                    if (users[decoded.username]) {
                        teamName = game.filterProfanity(teamName);
                        users[decoded.username].team = teamName;
                        auth.saveUsers(users);
                        socket.emit('team-update', { team: teamName });
                    }
                } catch (e) {}
            });
        });
    }
};

function isAdmin(token) {
    try {
        const decoded = auth.verifyToken(token);
        return decoded.isAdmin === true;
    } catch (e) {
        return false;
    }
}
