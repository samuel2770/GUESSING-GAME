const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

// ── IN-MEMORY STORE ─────────────────────────────────────────────────────────
// sessions: { [code]: Session }
const sessions = {};

function createSession(masterSocket, masterName) {
  const code = genCode();
  const masterId = masterSocket.id;
  const session = {
    code,
    masterId,
    phase: 'lobby',       // lobby | playing | ended
    players: [
      { id: masterId, name: masterName, score: 0, attempts: 0, eliminated: false }
    ],
    question: '',
    answer: '',
    winnerId: null,
    winnerName: null,
    timer: null,
    timeLeft: 60,
    roundNum: 0,
    messages: []          // full chat history for late joiners
  };
  sessions[code] = session;
  return session;
}

function getSession(code) { return sessions[code] || null; }

function deleteSession(code) {
  const s = sessions[code];
  if (s && s.timer) clearInterval(s.timer);
  delete sessions[code];
}

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do { code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); }
  while (sessions[code]);
  return code;
}

function sessionPayload(session, forPlayerId) {
  // Send answer only to the current game master
  return {
    code: session.code,
    masterId: session.masterId,
    phase: session.phase,
    players: session.players,
    question: session.question,
    // reveal answer to master, or after game ends
    answer: (forPlayerId === session.masterId || session.phase === 'ended') ? session.answer : '',
    winnerId: session.winnerId,
    winnerName: session.winnerName,
    timeLeft: session.timeLeft,
    roundNum: session.roundNum,
    messages: session.messages
  };
}

function broadcast(session) {
  session.players.forEach(p => {
    io.to(p.id).emit('session:update', sessionPayload(session, p.id));
  });
}

function sysMsg(session, text, subtype = 'info') {
  const msg = { id: uuidv4(), type: 'system', subtype, text, ts: Date.now() };
  session.messages.push(msg);
  return msg;
}

function startTimer(session) {
  if (session.timer) clearInterval(session.timer);
  session.timeLeft = 60;
  session.timer = setInterval(() => {
    session.timeLeft--;
    // broadcast just the tick to save bandwidth
    io.to(session.code).emit('session:tick', { timeLeft: session.timeLeft });
    if (session.timeLeft <= 0) {
      clearInterval(session.timer);
      session.timer = null;
      expireSession(session);
    }
  }, 1000);
}

function expireSession(session) {
  session.phase = 'ended';
  session.winnerId = null;
  session.winnerName = null;
  sysMsg(session, `⏰ Time's up! The answer was: <b>${session.answer}</b>. No winner this round.`, 'fail');
  rotateMaster(session);
  broadcast(session);
}

function rotateMaster(session) {
  const next = session.players.find(p => p.id !== session.masterId);
  if (next) {
    session.masterId = next.id;
    sysMsg(session, `<b>${next.name}</b> is now the game master.`, 'info');
  }
}

// ── SOCKET EVENTS ────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[+] connected: ${socket.id}`);

  // Create a new session
  socket.on('session:create', ({ name }, cb) => {
    if (!name || !name.trim()) return cb({ error: 'Name required' });
    const session = createSession(socket, name.trim());
    socket.join(session.code);
    sysMsg(session, `Room <b>#${session.code}</b> created. Share this code with friends!`);
    cb({ ok: true, code: session.code, payload: sessionPayload(session, socket.id) });
    console.log(`[session] created ${session.code} by ${name}`);
  });

  // Join an existing session
  socket.on('session:join', ({ name, code }, cb) => {
    if (!name || !name.trim()) return cb({ error: 'Name required' });
    const upper = (code || '').toUpperCase().trim();
    const session = getSession(upper);
    if (!session) return cb({ error: 'Room not found. Check the code and try again.' });
    if (session.phase === 'playing') return cb({ error: 'Game already in progress. Wait for the next round.' });
    if (session.players.find(p => p.id === socket.id)) return cb({ error: 'Already in this session.' });

    session.players.push({ id: socket.id, name: name.trim(), score: 0, attempts: 0, eliminated: false });
    socket.join(session.code);
    sysMsg(session, `<b>${name.trim()}</b> joined the room.`);
    cb({ ok: true, code: session.code, payload: sessionPayload(session, socket.id) });
    broadcast(session);
    console.log(`[session] ${name} joined ${session.code}`);
  });

  // Master starts the game
  socket.on('game:start', ({ code, question, answer }, cb) => {
    const session = getSession(code);
    if (!session) return cb && cb({ error: 'Session not found' });
    if (socket.id !== session.masterId) return cb && cb({ error: 'Only the game master can start.' });
    if (session.players.length < 2) return cb && cb({ error: 'Need at least 2 players.' });
    if (!question?.trim() || !answer?.trim()) return cb && cb({ error: 'Question and answer required.' });

    session.phase = 'playing';
    session.question = question.trim();
    session.answer = answer.trim().toLowerCase();
    session.winnerId = null;
    session.winnerName = null;
    session.roundNum++;
    session.players.forEach(p => { p.attempts = 0; p.eliminated = false; });
    sysMsg(session, `Round ${session.roundNum} has started! Good luck! 🎯`);
    sysMsg(session, session.question, 'question');
    startTimer(session);
    broadcast(session);
    if (cb) cb({ ok: true });
    console.log(`[game] round ${session.roundNum} started in ${session.code}`);
  });

  // Player submits a guess
  socket.on('game:guess', ({ code, guess }, cb) => {
    const session = getSession(code);
    if (!session) return cb && cb({ error: 'Session not found' });
    if (session.phase !== 'playing') return cb && cb({ error: 'Game is not active.' });
    if (session.winnerId) return cb && cb({ error: 'Round already over.' });
    if (socket.id === session.masterId) return cb && cb({ error: 'Game master cannot guess.' });

    const player = session.players.find(p => p.id === socket.id);
    if (!player) return cb && cb({ error: 'Player not in session.' });
    if (player.eliminated) return cb && cb({ error: 'You have no attempts left.' });

    player.attempts++;
    const correct = guess.trim().toLowerCase() === session.answer;

    const msg = {
      id: uuidv4(),
      type: 'chat',
      playerId: socket.id,
      playerName: player.name,
      text: guess.trim(),
      correct,
      ts: Date.now()
    };
    session.messages.push(msg);

    if (correct) {
      // Winner!
      if (session.timer) { clearInterval(session.timer); session.timer = null; }
      session.winnerId = socket.id;
      session.winnerName = player.name;
      session.phase = 'ended';
      player.score += 10;
      sysMsg(session, `🏆 <b>${player.name}</b> guessed it! The answer was <b>${session.answer}</b>. +10 points!`, 'win');
      rotateMaster(session);
    } else {
      if (player.attempts >= 3) {
        player.eliminated = true;
        sysMsg(session, `<b>${player.name}</b> used all 3 attempts and is eliminated this round.`, 'fail');
      }
      // Check if all non-master players are eliminated
      const activePlayers = session.players.filter(p => p.id !== session.masterId && !p.eliminated);
      if (activePlayers.length === 0 && !session.winnerId) {
        if (session.timer) { clearInterval(session.timer); session.timer = null; }
        session.phase = 'ended';
        sysMsg(session, `All players eliminated! The answer was <b>${session.answer}</b>.`, 'fail');
        rotateMaster(session);
      }
    }

    broadcast(session);
    if (cb) cb({ ok: true, correct });
  });

  // Chat message (non-guess, lobby chat)
  socket.on('chat:send', ({ code, text }) => {
    const session = getSession(code);
    if (!session) return;
    const player = session.players.find(p => p.id === socket.id);
    if (!player) return;
    const msg = { id: uuidv4(), type: 'chat', playerId: socket.id, playerName: player.name, text: text.trim(), ts: Date.now() };
    session.messages.push(msg);
    broadcast(session);
  });

  // Disconnect handler
  socket.on('disconnect', () => {
    console.log(`[-] disconnected: ${socket.id}`);
    // Find all sessions this socket was part of
    for (const code of Object.keys(sessions)) {
      const session = sessions[code];
      const idx = session.players.findIndex(p => p.id === socket.id);
      if (idx === -1) continue;
      const player = session.players[idx];
      session.players.splice(idx, 1);
      sysMsg(session, `<b>${player.name}</b> left the room.`);

      if (session.players.length === 0) {
        deleteSession(code);
        console.log(`[session] deleted ${code} (empty)`);
        continue;
      }

      // If master left, assign a new one
      if (socket.id === session.masterId) {
        session.masterId = session.players[0].id;
        sysMsg(session, `<b>${session.players[0].name}</b> is now the game master.`);
        if (session.phase === 'playing') {
          if (session.timer) { clearInterval(session.timer); session.timer = null; }
          session.phase = 'ended';
          sysMsg(session, 'Game master disconnected. Round cancelled.', 'fail');
        }
      }
      broadcast(session);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`🎯 Guessing Game server running on http://localhost:${PORT}`));
