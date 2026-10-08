// True when the site was built with a built-in Groq key (VITE_GROQ_API_KEY set
// in Vercel / .env). Only reads whether one exists; the key itself is never
// displayed, logged or copied anywhere. aiService.js already falls back to it.
export const HAS_BUILT_IN_KEY = !!(import.meta.env?.VITE_GROQ_API_KEY || "").trim();
