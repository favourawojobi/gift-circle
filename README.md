# Gift Circle: The Unwrap Game

**Secret Santa, turned into a game.**

A Secret Santa circle where **Netlify Server** keeps every match sealed behind clues you unlock by playing a holiday trivia hunt — then everyone guesses who their Santa was.

## How It Works

1. **Create a circle (Act 1):** An organiser creates a circle with a name, their own name, and an optional budget hint. Members join via shareable invite link or short join code (`GIFT-XXXXXX`), adding up to 3 wishlist items and 1 fun fact. The organiser can add pair exclusions and run the draw.
2. **Unlock clues & reveal (Act 2):** Each member opens their personal link (`/?token=...`). Their match is sealed behind 3 server-generated clues (wishlist tease, fun fact riddle, category/budget hint). Answering holiday trivia unlocks clues (-50 pts per clue, +10 pts for first-try answers), or members can reveal early after 1+ clue to keep more points.
3. **Guess Your Santa & Leaderboard (Act 3):** Pick who drew you (+200 pts if right) and see the circle leaderboard, crowning **Super Sleuth** for guessing correctly with the fewest clues.

## How Netlify Server Powers the Core

- **Single server entry:** `netlify/server/index.js` handles all circle creation, joining, exclusions, derangement draw (`netlify/server/draw.js`), trivia verification & clue generation (`netlify/server/game.js`), Santa guessing, leaderboard scoring, and Demo Mode (`netlify/server/demo.js`).
- **Durable persistence:** All state is stored in **Netlify Blobs** (`@netlify/blobs`, `gift-circle-data` store) — nothing is held only in server memory, so returning via a personal link hours later restores exact state.
- **Server-side secrecy:** The draw, un-unlocked clues, and trivia answer indexes never leave the server. API responses for a member only return that member's own earned state.

## Demo Mode (2-Minute Judge Walkthrough)

Click **"Try the 2-minute demo"** on the landing page to launch an isolated 5-player Demo Circle (`Amara`, `Tomás`, `Priya`, `Kofi`, and `You`) with the draw already run server-side and sample scores pre-filled on the leaderboard. Every demo screen includes a **Step 1–5** indicator and a **Restart demo** button that resets demo state server-side without affecting real circles.

## Running Locally

Requires **Node.js 24+** (for Netlify Server local runtime).

```bash
npm install
npx netlify dev --offline
```

Then open `http://localhost:8888`.
