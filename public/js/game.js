// ── CLIENT GAME LOGIC ──────────────────────────────────────────────────────
const socket = io();

// ── STATE ──────────────────────────────────────────────────────────────────
const S = {
  myId: null,
  myName: '',
  code: null,
  session: null,
};

// ── DOM REFS ───────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const screens = { entry: $('screen-entry'), game: $('screen-game') };

// Entry
const inpName      = $('inp-name');
const inpCode      = $('inp-code');
const btnCreate    = $('btn-create');
const btnJoin      = $('btn-join');
const entryError   = $('entry-error');

// Game sidebar
const sbCode       = $('sb-code');
const sbPhase      = $('sb-phase');
const sbCount      = $('sb-count');
const playerList   = $('player-list');
const sbTimer      = $('sb-timer');
const timerNum     = $('timer-num');
const ringFill     = $('ring-fill');
const btnLeave     = $('btn-leave');

// Main
const mainTitle    = $('main-title');
const mainMeta     = $('main-meta');
const masterPanel  = $('master-panel');
const panelLabel   = $('panel-label');
const inpQuestion  = $('inp-question');
const inpAnswer    = $('inp-answer');
const btnToggleAns = $('btn-toggle-answer');
const btnStart     = $('btn-start');
const startHint    = $('start-hint');
const chat         = $('chat');
const inputBar     = $('input-bar');
const inputWrap    = $('input-wrap');
const inpGuess     = $('inp-guess');
const btnGuess     = $('btn-guess');
const inputStatus  = $('input-status');
const toast        = $('toast');
const btnCopyCode  = $('btn-copy-code');

// ── COLORS ─────────────────────────────────────────────────────────────────
const COLORS = [
  ['#B5D4F4','#0C447C'], ['#9FE1CB','#085041'], ['#FAC775','#633806'],
  ['#F4C0D1','#72243E'], ['#CECBF6','#3C3489'], ['#F5C4B3','#712B13'],
  ['#C0DD97','#3B6D11'], ['#F7C1C1','#791F1F'], ['#85B7EB','#185FA5'],
  ['#5DCAA5','#0F6E56'],
];
function playerColor(idx) { return COLORS[idx % COLORS.length]; }

// ── UTILS ──────────────────────────────────────────────────────────────────
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
}

function showError(msg) {
  entryError.textContent = msg;
  entryError.classList.remove('hidden');
}
function clearError() { entryError.classList.add('hidden'); }

let toastTimer;
function showToast(msg, dur = 2200) {
  toast.textContent = msg;
  toast.classList.remove('hidden');
  requestAnimationFrame(() => toast.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.classList.add('hidden'), 300);
  }, dur);
}

function initials(name) { return (name || '?').slice(0, 2).toUpperCase(); }

function myPlayer() {
  if (!S.session) return null;
  return S.session.players.find(p => p.id === S.myId);
}

function isMaster() {
  return S.session && S.myId === S.session.masterId;
}

// ── SOCKET SETUP ───────────────────────────────────────────────────────────
socket.on('connect', () => { S.myId = socket.id; });

socket.on('session:update', (session) => {
  S.session = session;
  renderGame();
});

socket.on('session:tick', ({ timeLeft }) => {
  if (!S.session) return;
  S.session.timeLeft = timeLeft;
  renderTimer(timeLeft);
});

// ── ENTRY HANDLERS ─────────────────────────────────────────────────────────
function validateName() {
  const n = inpName.value.trim();
  if (!n) { showError('Please enter your name.'); return null; }
  if (n.length < 2) { showError('Name must be at least 2 characters.'); return null; }
  return n;
}

btnCreate.addEventListener('click', () => {
  clearError();
  const name = validateName();
  if (!name) return;
  S.myName = name;
  socket.emit('session:create', { name }, (res) => {
    if (res.error) return showError(res.error);
    S.code = res.code;
    S.session = res.payload;
    showScreen('game');
    renderGame();
    showToast(`Room #${res.code} created! Share the code with friends.`);
  });
});

btnJoin.addEventListener('click', doJoin);
inpCode.addEventListener('keydown', e => { if (e.key === 'Enter') doJoin(); });
inpName.addEventListener('keydown', e => { if (e.key === 'Enter') btnCreate.click(); });

function doJoin() {
  clearError();
  const name = validateName();
  if (!name) return;
  const code = inpCode.value.trim().toUpperCase();
  if (!code || code.length !== 4) { showError('Enter a valid 4-character room code.'); return; }
  S.myName = name;
  socket.emit('session:join', { name, code }, (res) => {
    if (res.error) return showError(res.error);
    S.code = res.code;
    S.session = res.payload;
    showScreen('game');
    renderGame();
    smokeJoin();
    showToast(`Joined room #${res.code}`);
  });
}

// ── COPY CODE ──────────────────────────────────────────────────────────────
btnCopyCode.addEventListener('click', () => {
  navigator.clipboard.writeText(S.session?.code || '').then(() => showToast('Room code copied!'));
});

// ── LEAVE ──────────────────────────────────────────────────────────────────
btnLeave.addEventListener('click', () => {
  socket.disconnect();
  S.session = null; S.code = null;
  showScreen('entry');
  showToast('Left the room.');
  socket.connect();
});

// ── MASTER PANEL ───────────────────────────────────────────────────────────
btnToggleAns.addEventListener('click', () => {
  const shown = inpAnswer.type === 'text';
  inpAnswer.type = shown ? 'password' : 'text';
  $('eye-icon').innerHTML = shown
    ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
    : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
});

btnStart.addEventListener('click', () => {
  const q = inpQuestion.value.trim();
  const a = inpAnswer.value.trim();
  if (!q || !a) return showToast('Enter both a question and an answer.');
  socket.emit('game:start', { code: S.code, question: q, answer: a }, (res) => {
    if (res?.error) return showToast(res.error);
    inpQuestion.value = '';
    inpAnswer.value = '';
  });
});

// ── GUESS ──────────────────────────────────────────────────────────────────
btnGuess.addEventListener('click', submitGuess);
inpGuess.addEventListener('keydown', e => { if (e.key === 'Enter') submitGuess(); });

function submitGuess() {
  const g = inpGuess.value.trim();
  if (!g) return;
  inpGuess.value = '';
  socket.emit('game:guess', { code: S.code, guess: g }, (res) => {
    if (res?.error) showToast(res.error);
  });
}

// ── RENDER ─────────────────────────────────────────────────────────────────
function renderGame() {
  if (!S.session) return;
  const sess = S.session;
  const me = myPlayer();
  const master = sess.players.find(p => p.id === sess.masterId);
  const amMaster = isMaster();
  const phase = sess.phase;

  // Sidebar
  sbCode.textContent = sess.code;
  sbPhase.textContent = phase === 'lobby' ? 'Lobby' : phase === 'playing' ? 'Live' : 'Round ended';
  sbPhase.className = 'phase-badge ' + phase;
  sbCount.textContent = sess.players.length;

  // Players
  playerList.innerHTML = sess.players.map((p, i) => {
    const [bg, fg] = playerColor(i);
    const isMe = p.id === S.myId;
    const isCurMaster = p.id === sess.masterId;
    return `
      <div class="player-item${isMe ? ' is-me' : ''}">
        ${isCurMaster ? '<span class="player-crown">👑</span>' : ''}
        <div class="avatar" style="background:${bg};color:${fg}">${initials(p.name)}</div>
        <div class="player-info">
          <div class="player-name">${escHtml(p.name)}</div>
          ${isMe ? '<div class="player-you">you</div>' : ''}
          ${p.eliminated && phase === 'playing' ? '<div class="player-elim">eliminated</div>' : ''}
        </div>
        <div class="player-score">${p.score}</div>
      </div>`;
  }).join('');

  // Timer
  if (phase === 'playing') {
    sbTimer.style.display = '';
    renderTimer(sess.timeLeft);
  } else {
    sbTimer.style.display = 'none';
  }

  // Main header
  mainTitle.textContent = phase === 'lobby'
    ? `Waiting in lobby...`
    : phase === 'playing'
    ? `Round ${sess.roundNum} — Guess it!`
    : `Round ${sess.roundNum} ended`;

  mainMeta.textContent = master ? `Game master: ${master.name}` : '';

  // Master panel
  const showPanel = amMaster && (phase === 'lobby' || phase === 'ended');
  masterPanel.style.display = showPanel ? '' : 'none';

  if (showPanel) {
    const needMore = sess.players.length < 2;
    btnStart.disabled = needMore || !inpQuestion.value.trim() || !inpAnswer.value.trim();
    startHint.textContent = needMore ? '(need at least 2 players)' : '';
    // Listen to input changes to re-evaluate start button
    inpQuestion.oninput = inpAnswer.oninput = () => {
      const q = inpQuestion.value.trim(), a = inpAnswer.value.trim();
      btnStart.disabled = !q || !a || sess.players.length < 2;
    };
  }

  // Chat messages
  renderMessages(sess.messages);

  // Input bar
  renderInputBar(sess, me);
}

function renderTimer(timeLeft) {
  timerNum.textContent = timeLeft;
  const pct = timeLeft / 60;
  const circ = 213.6;
  ringFill.style.strokeDashoffset = circ * (1 - pct);
  if (timeLeft <= 10) {
    ringFill.style.stroke = '#ff4f4f';
    timerNum.style.color = '#ff4f4f';
  } else if (timeLeft <= 20) {
    ringFill.style.stroke = '#f5a623';
    timerNum.style.color = '#f5a623';
  } else {
    ringFill.style.stroke = '#22c97a';
    timerNum.style.color = 'var(--txt)';
  }
}

let lastMsgCount = 0;
function renderMessages(messages) {
  // Only re-render if new messages added
  if (messages.length === lastMsgCount) return;
  lastMsgCount = messages.length;

  const sess = S.session;
  chat.innerHTML = messages.map(m => {
    if (m.type === 'system') {
      return `<div class="msg system"><div class="sys-bubble ${m.subtype || 'info'}">${m.text}</div></div>`;
    }
    if (m.type === 'question') {
      return `<div class="msg system"><div class="sys-bubble question">❓ ${escHtml(m.text)}</div></div>`;
    }
    // chat msg
    const isMe = m.playerId === S.myId;
    const pIdx = sess.players.findIndex(p => p.id === m.playerId);
    const [bg, fg] = playerColor(pIdx >= 0 ? pIdx : 0);
    const tag = m.correct === true
      ? '<span class="msg-tag tag-correct">✓ correct</span>'
      : m.correct === false
      ? '<span class="msg-tag tag-wrong">✗ wrong</span>'
      : '';
    return `
      <div class="msg ${isMe ? 'mine' : 'theirs'}">
        <div class="msg-meta">
          <div class="msg-avatar" style="background:${bg};color:${fg}">${initials(m.playerName)}</div>
          <span>${isMe ? 'You' : escHtml(m.playerName)}</span>
          ${tag}
        </div>
        <div class="bubble">${escHtml(m.text)}</div>
      </div>`;
  }).join('');

  // Scroll to bottom
  chat.scrollTop = chat.scrollHeight;

  // Trigger smoke on win/expire messages
  const last = messages[messages.length - 1];
  if (last?.type === 'system') {
    if (last.subtype === 'win') smokeWin();
    if (last.subtype === 'fail' && last.text.includes('Time')) smokeExpire();
  }
}

function renderInputBar(sess, me) {
  const phase = sess.phase;
  const amMaster = isMaster();
  const eliminated = me?.eliminated || false;
  const myAttempts = me?.attempts || 0;
  const maxAtt = 3;
  const canGuess = phase === 'playing' && !amMaster && !eliminated && !sess.winnerId;

  // Attempt dots
  const dots = ['att-0', 'att-1', 'att-2'];
  dots.forEach((id, i) => {
    const el = $(id);
    if (!el) return;
    el.className = 'att-dot ' + (i < myAttempts ? 'used' : 'left');
  });

  if (canGuess) {
    inputWrap.style.display = '';
    inpGuess.disabled = false;
    btnGuess.disabled = false;
    inputStatus.textContent = `${maxAtt - myAttempts} attempt${maxAtt - myAttempts !== 1 ? 's' : ''} remaining`;
    inputStatus.style.color = myAttempts >= 2 ? 'var(--red)' : 'var(--txt3)';
  } else {
    inputWrap.style.display = 'none';
    if (phase === 'lobby' && !amMaster) {
      inputStatus.textContent = 'Waiting for the game master to set a question and start...';
    } else if (phase === 'lobby' && amMaster) {
      inputStatus.textContent = 'Set a question above and start the game when everyone is ready.';
    } else if (amMaster && phase === 'playing') {
      inputStatus.textContent = 'You are the game master — watch your players guess!';
    } else if (eliminated) {
      inputStatus.textContent = 'You have been eliminated from this round.';
    } else if (sess.winnerId) {
      const winner = sess.players.find(p => p.id === sess.winnerId);
      inputStatus.textContent = sess.winnerId === S.myId ? '🏆 You won this round!' : `${winner?.name || 'Someone'} won this round.`;
    } else if (phase === 'ended') {
      inputStatus.textContent = amMaster ? 'Set the next question above.' : 'Waiting for the next round...';
    } else {
      inputStatus.textContent = '';
    }
    inputStatus.style.color = 'var(--txt3)';
  }
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Allow <b> in system messages (trusted server content only)
// We use innerHTML only for system messages from the server, and
// those are never derived from user input. User input is always escaped.
// We patch the system message renderer above to allow <b> in sys-bubble.
// The escHtml is applied only to user-generated content (names, guesses).

// Unescaped sys messages — override for trusted content
const _renderMessages = renderMessages;
// (already uses m.text directly for system messages which is server-controlled)
