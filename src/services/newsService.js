// src/services/newsService.js
//
// Client-side football news service. Talks to the /api/news serverless
// function (never directly to RSS feeds or news APIs from the browser —
// see api/news.js for why). Adds an in-memory cache, request timeout, and
// a retry-friendly error shape on top, so the UI layer stays simple.

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const REQUEST_TIMEOUT_MS = 12000; // gives the server's parallel RSS fetch (6s cap per feed) headroom to finish

const cache = new Map(); // key -> { data, expiresAt }

function cacheKey(filters) {
  return JSON.stringify({
    team: filters.team || "",
    league: filters.league || "",
    competition: filters.competition || "",
    country: filters.country || "",
    source: filters.source || "all",
    limit: filters.limit || 8,
  });
}

/**
 * Fetches football news matching the given filters.
 * Always resolves (never throws) — on any failure it returns mock articles
 * so the UI always has something to render, with `source: "mock"` and an
 * `error` message the caller can surface (e.g. as a toast).
 *
 * @param {object} filters
 * @param {string} [filters.team]
 * @param {string} [filters.league]
 * @param {string} [filters.competition]
 * @param {string} [filters.country]
 * @param {string} [filters.source] - one RSS outlet id (see availableSources
 *   in the result), or "all"/omitted for the combined view across sources
 * @param {number} [filters.limit]
 * @param {boolean} [filters.skipCache] - force a fresh fetch (used by Retry)
 */
export async function fetchFootballNews(filters = {}) {
  const key = cacheKey(filters);
  const cached = cache.get(key);
  if (!filters.skipCache && cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, fromCache: true };
  }

  const params = new URLSearchParams();
  if (filters.team) params.set("team", filters.team);
  if (filters.league) params.set("league", filters.league);
  if (filters.competition) params.set("competition", filters.competition);
  if (filters.country) params.set("country", filters.country);
  if (filters.source) params.set("source", filters.source);
  params.set("limit", String(filters.limit || 8));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`/api/news?${params.toString()}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`News request failed (${res.status})`);
    const data = await res.json();
    const result = { articles: data.articles || [], source: data.provider || "mock", availableSources: data.sources || [], note: data.note || null, error: null };
    cache.set(key, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return { ...result, fromCache: false };
  } catch (err) {
    clearTimeout(timer);
    const message = err.name === "AbortError" ? "News request timed out." : "Couldn't load football news right now.";
    // Serve stale cache if we have it rather than nothing.
    if (cached) return { ...cached.data, fromCache: true, error: message };
    return { articles: [], source: "none", availableSources: [], note: null, error: message, fromCache: false };
  }
}

/** Formats a list of articles into a compact text block suitable for
 *  inserting into an AI prompt as grounding context. */
export function formatNewsForPrompt(articles, maxItems = 5) {
  if (!articles || articles.length === 0) return "";
  const lines = articles.slice(0, maxItems).map((a) => `- ${a.headline} (${a.source})`);
  return `Recent real football news for context (use this to ground the content in what's actually happening — don't just repeat headlines verbatim):\n${lines.join("\n")}`;
}

export function clearNewsCache() {
  cache.clear();
}

/**
 * Fetches real upcoming fixtures from /api/fixtures. Like fetchFootballNews,
 * this always resolves — if football-data.org isn't configured or the
 * request fails, it returns an empty list with `configured`/`note` set so
 * the UI can show an honest message instead of fabricated fixtures.
 */
const fixturesCache = { data: null, expiresAt: 0 };
export async function fetchUpcomingFixtures({ limit = 6, skipCache = false } = {}) {
  if (!skipCache && fixturesCache.data && fixturesCache.expiresAt > Date.now()) {
    return { ...fixturesCache.data, fromCache: true };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`/api/fixtures?limit=${limit}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`Fixtures request failed (${res.status})`);
    const data = await res.json();
    const result = { fixtures: data.fixtures || [], configured: !!data.configured, note: data.note || null, error: null };
    fixturesCache.data = result;
    fixturesCache.expiresAt = Date.now() + CACHE_TTL_MS;
    return { ...result, fromCache: false };
  } catch (err) {
    clearTimeout(timer);
    return { fixtures: [], configured: false, note: null, error: "Couldn't load fixtures right now.", fromCache: false };
  }
}
