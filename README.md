# Paayal — Personal Voice AI Assistant

**Paayal** is a dark-crimson futuristic personal voice AI assistant built with **Next.js (App Router)**, **TypeScript**, and pure **Vanilla CSS**. She combines an audio-reactive glowing core with hands-free wake-word detection (`"Hey Paayal"`), push-to-talk, **Gemini tool calling**, **ElevenLabs text-to-speech**, real-world tools (YouTube, Google Calendar, Stock snapshots), and persistent **long-term memory**.

---

## Features

- **Dark Crimson Futuristic UI & Audio-Reactive Core**: 60fps HTML5 `<canvas>` + layered radial CSS ember sphere driven directly by Web Audio API `AnalyserNode` amplitude when speaking. Distinct visual states for `idle`, `wake-listening`, `listening`, `thinking`, and `speaking`.
- **Wake Phrase & Push-to-Talk**:
  - Hands-free `"Hey Paayal"` detection via the Web Speech API (with fuzzy phonetic matching for `"payal"`, `"paial"`, etc., and automatic mic pause while Paayal is speaking so she never triggers herself).
  - Click the core, press **Talk**, or hold **Spacebar** for instant push-to-talk. Press **Esc** to interrupt speech immediately.
  - Full text command bar fallback for quiet environments or browsers without Web Speech API.
- **Gemini Brain + Multi-Turn Tool Calling** (`/api/chat`):
  - `get_youtube_channel_stats` — live subscriber count, views, video count, and recent uploads.
  - `get_youtube_latest_comments` — latest viewer comments across your channel.
  - `suggest_youtube_upload_ideas` — grounds 3 fresh upload concepts in your real channel metrics and audience comments.
  - `list_calendar_events` — upcoming meetings from Google Calendar (OAuth token for private calendars, API key for public calendars).
  - `create_calendar_event` — books meetings directly when `GOOGLE_CALENDAR_ACCESS_TOKEN` is provided, or returns a one-click pre-filled Google Calendar quick-add link when only an API key is configured.
  - `get_stock_quote` — live/delayed market price, 1-month sparkline, 5-day move, 52-week range position, volume ratio, and concise analysis (*informational only — not financial advice*).
  - `remember_fact` / `forget_fact` / `list_memories` — autonomous long-term memory tools.
- **ElevenLabs Voice** (`/api/tts`):
  - Streams speech from your configured ElevenLabs voice ID with markdown stripping for natural spoken delivery.
  - Automatically falls back to browser `speechSynthesis` (still pulsing the core!) if ElevenLabs is unavailable or hits quota.
- **Long-Term Memory Vault** (`/api/memory`):
  - Automatically injects saved facts about you into Gemini's system prompt on **every single chat turn**.
  - Local dev stores atomically in `data/memory.json` (gitignored).
  - On Vercel, set Upstash Redis / Vercel KV REST credentials for durable cloud storage across cold starts; without KV it gracefully mirrors memories between browser `localStorage` and `/tmp/paayal-memory.json`.
  - View, search, add, delete, and export your memory vault as JSON from the UI.

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your keys in `.env.local` (never commit `.env.local`!):
   - `GEMINI_API_KEY` — Google Gemini API key
   - `ELEVENLABS_API_KEY` & `ELEVENLABS_VOICE_ID` — ElevenLabs TTS credentials
   - `YOUTUBE_API_KEY` & optional `YOUTUBE_CHANNEL_ID` (your `UC...` ID or `@handle`)
   - `GOOGLE_CALENDAR_API_KEY` & `GOOGLE_CALENDAR_ID` (and optional `GOOGLE_CALENDAR_ACCESS_TOKEN` for private calendars & direct event creation)

3. **Run locally**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in **Chrome**, **Edge**, or **Safari** for full Web Speech API wake-phrase support.

4. **Production build & lint**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Important API Notes

### Google Calendar (Read vs. Create)
- A **Google Calendar API key** only permits reading **public** calendars (using the calendar's email/ID rather than `primary`).
- Reading your **private** calendar and **creating meetings directly** requires an **OAuth 2.0 Bearer token** (`GOOGLE_CALENDAR_ACCESS_TOKEN`) with the `https://www.googleapis.com/auth/calendar` scope.
- When no OAuth token is set, Paayal still prepares a **one-click pre-filled Google Calendar link** so you can confirm the meeting in one tap.

### YouTube Channel Configuration
- Enter your channel `@handle` or `UC...` Channel ID inside the app's **Tools & Settings** drawer (sliders icon) or set `YOUTUBE_CHANNEL_ID` in `.env.local`.

### Stock Quotes
- Powered by public market chart data (e.g., `AAPL`, `NVDA`, `MSFT`, or Indian NSE tickers like `RELIANCE.NS`, `TCS.NS`).
- Cached server-side for 60 seconds.
- Strictly **informational only** — not financial or investment advice.

### Security Reminder
- Never expose or hardcode API keys in client-side code, git commits, `.env.example`, or public chats. If you ever paste keys into a chat or repo, rotate them immediately from the provider dashboard (Google AI Studio / Cloud Console, ElevenLabs).

---

## Deploying to Vercel

1. Push this repository to GitHub (verify `.env.local` and `data/` are gitignored — only `.env.example` should be committed).
2. Import the repository in **Vercel** (`Framework Preset: Next.js`).
3. Add all variables from `.env.example` under **Project Settings → Environment Variables**.
4. *(Recommended for persistent memory)* Connect **Upstash Redis** from the Vercel Marketplace so `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set automatically.
5. Deploy! `vercel.json` is already configured with extended serverless function timeouts for `/api/chat` and `/api/tts`.
   - Note: Web Speech API wake phrase and microphone access require **HTTPS**, which Vercel provides automatically.

---

## Project Structure

```text
src/
  app/
    api/
      chat/route.ts          # Gemini brain + multi-turn tool loop
      tts/route.ts           # ElevenLabs audio streaming proxy
      memory/route.ts        # Memory vault GET / POST
      memory/[id]/route.ts   # Memory item PUT / DELETE
      config/route.ts        # Non-secret user preferences
      status/route.ts        # Safe boolean integration health status
      youtube/overview/route.ts
      calendar/events/route.ts
      stock/route.ts
    globals.css              # Dark crimson futuristic Vanilla CSS design system
    layout.tsx               # Fonts & metadata
    page.tsx
  components/
    PaayalApp.tsx            # Main orchestrator (voice, chat, memory, shortcuts)
    PaayalCore.tsx           # 60fps audio-reactive glowing core
    TopBar.tsx               # Minimal header & drawer triggers
    ConversationDrawer.tsx   # Full transcript & expandable tool cards
    MemoryDrawer.tsx         # Long-term Memory Vault UI
    ToolsDrawer.tsx          # Live status, settings, and direct tool tester
    ToolCard.tsx             # YouTube, Calendar, Stock & Memory result cards
  hooks/
    useSpeechRecognition.ts  # "Hey Paayal" wake phrase + push-to-talk
    useVoicePlayer.ts        # ElevenLabs playback + AnalyserNode + fallback
    useSoundFx.ts            # Subtle synthesized wake/send chimes
  lib/
    gemini.ts
    memory-store.ts
    config-store.ts
    sanitize.ts
    types.ts
    tools/
      index.ts
      youtube.ts
      calendar.ts
      stocks.ts
```
