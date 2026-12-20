# Jelly Cola Party

A playful multiplayer party-game platform built with HTML, CSS, JavaScript, Vercel serverless functions, and Supabase PostgreSQL.

## Included
- Premium responsive retro-modern arcade interface
- Create a room and generate a six-character room code
- QR join link (uses an external QR image service)
- Player join and lobby list
- Host game selection and room state
- Four mini-games: Crack the Word, Decode the Emoji, What's That?!, and 5-Second Rush
- Player scores and results leaderboard
- Polling-based room synchronization

## Requirements
- Node.js 18 or newer
- A Supabase project
- Vercel account and CLI

## Local setup (Windows PowerShell)

1. Extract the ZIP.
2. Open the extracted `jelly-cola-party` folder in VS Code.
3. Open Terminal → New Terminal (PowerShell).
4. Install dependencies:

```powershell
npm install
```

5. Copy the example environment file:

```powershell
Copy-Item .env.example .env.local
```

6. Open `.env.local` and add your Supabase project URL and **server-side** secret/service-role key. Never paste that key into `public/` files or commit it.
7. In Supabase → SQL Editor, run the complete contents of `database.sql`.
8. Start locally:

```powershell
npx vercel dev
```

9. Open `http://localhost:3000`.

## Vercel deployment
- Import/push the project to GitHub and connect it to Vercel, or deploy with `npx vercel`.
- Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Vercel Development, Preview, and Production environments.
- Deploy, then test with a second device using mobile data.

## Important implementation notes
This is a clean rebuild starter, not a claim of production certification. Before a public event, complete the security and multi-device test plan below.

### Test checklist
- [ ] Host creates a room
- [ ] Host QR code points to the room join URL
- [ ] Player joins using QR
- [ ] Player joins using a room code
- [ ] Multiple players appear in the lobby
- [ ] Host starts each of the four games
- [ ] Host can return to game selection
- [ ] Scores and leaderboard update
- [ ] Players can refresh and reconnect
- [ ] A second device can join over mobile data after deployment
- [ ] Verify rate limiting, abuse prevention, room expiry, host handoff, and server-authoritative scoring

### Known limitations to address before production
- The current implementation uses polling, not Supabase Realtime.
- Host-controlled game actions and the demo scoring path are intentionally simple; a production release should validate answers and award points server-side rather than trusting browser actions.
- The 5-second timer currently runs on the host client.
- Room cleanup function is provided but not scheduled.
- QR image generation uses `api.qrserver.com`; replace with a bundled QR library if you want no external QR dependency.
- The API should be extended with rate limiting, stronger request validation, host handoff, and stale-player cleanup.
- The current mini-game question bank is a starter set and should be expanded.

## Security
The Supabase secret key is read only by the serverless API from environment variables. Never expose it in browser code, source control, screenshots, or chat.
