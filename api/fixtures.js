// api/fixtures.js
//
// GET /api/fixtures?limit=
//
// Real upcoming-match data for the "Upcoming Fixtures" panel, replacing the
// old hardcoded UPCOMING_MATCHES list in features/studio/categories.js.
// Uses the same football-data.org API the news blending already supports —
// set FOOTBALL_DATA_API_KEY in your environment to enable it (free tier:
// https://www.football-data.org/client/register). Without a key configured,
// this responds with configured: false and an empty list rather than
// inventing fake fixtures — the client shows an honest "not configured"
// message instead of fabricated data.

const FETCH_TIMEOUT_MS = 8000;

async function fetchWithTimeout(url, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const limit = Math.min(Number(req.query.limit) || 6, 20);
  const apiKey = process.env.FOOTBALL_DATA_API_KEY;

  if (!apiKey) {
    return res.status(200).json({
      fixtures: [],
      configured: false,
      note: "Add a free football-data.org API key (FOOTBALL_DATA_API_KEY) to show live upcoming fixtures.",
    });
  }

  try {
    const apiRes = await fetchWithTimeout("https://api.football-data.org/v4/matches?status=SCHEDULED", {
      headers: { "X-Auth-Token": apiKey },
    });
    if (!apiRes.ok) {
      return res.status(200).json({ fixtures: [], configured: true, note: "football-data.org request failed — showing no fixtures rather than guessing." });
    }
    const data = await apiRes.json();
    const matches = Array.isArray(data.matches) ? data.matches : [];
    const fixtures = matches
      .filter((m) => m.utcDate && new Date(m.utcDate) > new Date())
      .sort((a, b) => new Date(a.utcDate) - new Date(b.utcDate))
      .slice(0, limit)
      .map((m) => ({
        id: `fx-${m.id}`,
        homeTeam: m.homeTeam?.name || "TBD",
        awayTeam: m.awayTeam?.name || "TBD",
        competition: m.competition?.name || null,
        kickoff: m.utcDate,
        label: `${m.homeTeam?.name || "TBD"} vs ${m.awayTeam?.name || "TBD"}`,
      }));
    return res.status(200).json({ fixtures, configured: true });
  } catch (err) {
    console.error("Error fetching fixtures:", err);
    return res.status(200).json({ fixtures: [], configured: true, note: "Couldn't reach football-data.org right now." });
  }
}
