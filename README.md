# Pitchcraft — Run This For Real

Claude's own chat preview blocks outbound network requests to external APIs
(Supabase, Groq, etc.) via Content-Security-Policy — that's why "Start Free
Trial" failed with "Refused to connect" / "Failed to fetch" when testing
inside the artifact tab. It's not a bug in the code; it's a restriction of
that preview sandbox specifically.

This folder is a normal, real Vite + React project with no such restriction.
Run it in any of the ways below and Supabase Auth (and later, Groq) will work
exactly as built.

## Option A — StackBlitz (fastest, no install)

1. Go to https://stackblitz.com and create a new **Vite + React** project.
2. Delete the default `src/App.jsx` it creates, and the rest of the sample files.
3. Copy each file from this folder into the same path in your StackBlitz
   project: `package.json`, `vite.config.js`, `index.html`, `tailwind.config.js`,
   `postcss.config.js`, `src/main.jsx`, `src/index.css`, `src/App.jsx`.
4. StackBlitz auto-installs dependencies and runs the dev server — you'll get
   a live preview with a real, unrestricted network tab.

## Option B — Run it locally

Requires Node.js 18+ installed on your computer.

```bash
cd pitchcraft
npm install
npm run dev
```

Then open the local URL it prints (usually http://localhost:5173).

## Option C — Deploy it properly (Vercel/Netlify)

Push this folder to a GitHub repo, then import it into Vercel or Netlify —
both auto-detect Vite and deploy it with zero config. This also gives you a
real public URL, which you'll eventually want anyway for Supabase's Site URL
/ redirect settings.

## After it's running

Test the full flow again: Sign Up → check your email → click the
confirmation link → come back and click "I've clicked the link — Continue."
It should now work end-to-end since there's no CSP blocking the request to
Supabase this time.
