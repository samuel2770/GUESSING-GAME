# 🎯 Guessing Game — Real-time Multiplayer

A fully functional real-time multiplayer guessing game built with **Node.js**, **Express**, and **Socket.io**.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the server
node server.js

# 3. Open in your browser
# http://localhost:3000
```

Share the URL with friends on the same network (or deploy online).

---

## How to Play

### Setup
1. One player clicks **"Create a Room"** — they become the **Game Master** 👑
2. They share the 4-letter room code with friends
3. Friends enter their name + the code and click **"Join"**

### Starting a Round
- The Game Master types a **question** and a **secret answer** in the panel at the top
- Once 2+ players are in the room, click **"Start Game"**
- The 60-second countdown begins

### Guessing
- All players (except the Game Master) see the question
- Each player has **3 attempts** to guess correctly
- Wrong guesses are visible to everyone in the chat
- Running out of attempts = eliminated for that round

### Winning / Losing
| Condition | Outcome |
|-----------|---------|
| Player guesses correctly | +10 points, answer revealed, round ends |
| Timer hits 0 | No winner, answer revealed, no points |
| All players eliminated | No winner, answer revealed |

### Next Round
- After each round, the **Game Master role rotates** to the next player
- New master sets a new question and starts again

---

## Project Structure

```
guessing-game/
├── server.js          # Node.js + Socket.io backend
├── public/
│   ├── index.html     # Main HTML
│   ├── css/
│   │   └── style.css  # Full dark-mode UI
│   └── js/
│       ├── smoke.js   # Particle animation system
│       └── game.js    # Socket.io client + rendering
└── package.json
```

## Socket Events

| Event | Direction | Description |
|-------|-----------|-------------|
| `session:create` | client → server | Create a new room |
| `session:join` | client → server | Join existing room |
| `session:update` | server → client | Full session state sync |
| `session:tick` | server → client | Timer tick (every second) |
| `game:start` | client → server | Master starts the round |
| `game:guess` | client → server | Player submits a guess |
| `chat:send` | client → server | Send a lobby message |

## Deploying to Production

### Railway / Render / Fly.io
```bash
# Set start command to:
node server.js

# Set PORT env var if needed (defaults to 3000)
```

### Heroku
```bash
# Add Procfile:
echo "web: node server.js" > Procfile
heroku create
git push heroku main
```

### Environment Variables
| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
