// api/news.js
//
// GET /api/news?team=&league=&competition=&country=&source=&limit=&maxAgeHours=
//
// Runs server-side (Vercel serverless function) specifically because most
// RSS feeds and news APIs don't send CORS headers — a browser calling them
// directly would be blocked regardless of where this app is hosted. This
// endpoint fetches on the server (no CORS restriction there) and returns
// clean, normalized JSON to the client.
//
// Tries providers in order (football-data.org first if configured, since
// it returns richer structured data, then RSS) and merges whatever comes
// back. If every provider fails or returns nothing, responds with
// mock data instead of an error — the client can still render something.
//
// `source` lets the client request one specific RSS outlet instead of the
// merged pool (see getAvailableSources() for the id list) — pass "all" or
// omit it for the normal combined view.
//
// `maxAgeHours` (default 48) drops anything older than that so what comes
// back is genuinely current, not a week-old story that happens to still be
// near the top of a quiet feed. If filtering by age would leave nothing
// (a slow news day), the unfiltered set is returned instead of an empty panel.

import { PROVIDERS, getMockArticles, getAvailableSources } from "./_lib/newsProviders.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { team, league, competition, country, source, limit, maxAgeHours } = req.query;
  const filters = {
    team: team || "",
    league: league || "",
    competition: competition || "",
    country: country || "",
    source: source || "all",
    limit: limit ? parseInt(limit, 10) : 8,
  };
  const maxAgeMs = (maxAgeHours ? parseFloat(maxAgeHours) : 48) * 60 * 60 * 1000;

  const results = [];
  const errors = [];

  for (const provider of PROVIDERS) {
    if (provider.requiresApiKey && !process.env.FOOTBALL_DATA_API_KEY) continue;
    try {
      const articles = await provider.fetchArticles(filters);
      if (articles.length) results.push(...articles);
    } catch (err) {
      errors.push(err.message);
    }
  }

  // De-dupe by headline in case multiple providers surface the same story.
  const seen = new Set();
  const merged = results.filter((a) => {
    const key = a.headline.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (merged.length === 0) {
    return res.status(200).json({
      articles: getMockArticles(filters),
      provider: "mock",
      sources: getAvailableSources(),
      note: errors.length ? `${errors.join("; ")} — showing example headlines.` : "No API key configured — showing example headlines.",
    });
  }

  const sorted = merged.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const now = Date.now();
  const current = sorted.filter((a) => now - new Date(a.publishedAt).getTime() <= maxAgeMs);
  const finalArticles = (current.length ? current : sorted).slice(0, filters.limit);

  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  return res.status(200).json({
    articles: finalArticles,
    provider: "live",
    sources: getAvailableSources(),
    note: current.length ? null : "No headlines in the last " + (maxAgeMs / 3600000) + "h — showing the most recent available instead.",
  });
}
