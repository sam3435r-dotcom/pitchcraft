// api/_lib/newsProviders.js
//
// Provider adapters for football news. Each adapter implements the same
// shape — `fetchArticles(filters) => Promise<NewsItem[]>` — so adding a new
// provider later (a different RSS feed, a different API) is just adding
// another adapter and registering it, without touching the rest of the app.
//
// NewsItem shape: { id, headline, source, url, publishedAt, league, team, snippet, image }

const RSS_FEEDS = [
  { id: "bbc", name: "BBC Sport Football", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
  // Sky's "football" feed is actually their general sports feed (tennis,
  // golf, rugby, NFL, etc. all mixed in) — urlIncludes filters it down to
  // only items whose article link contains "/football/".
  { id: "sky", name: "Sky Sports", url: "https://www.skysports.com/rss/12040", urlIncludes: "/football/" },
  { id: "guardian", name: "The Guardian Football", url: "https://www.theguardian.com/football/rss" },
  // Football365's site-wide /feed isn't reliable (confirmed empty in
  // production) — /mediawatch/feed is a real, verified-working subfeed.
  // Narrower (their media-reaction column, not every article) but genuine.
  { id: "football365", name: "Football365", url: "https://www.football365.com/mediawatch/feed" },
  // Replaces 90min, whose feed was confirmed returning only ~year-old
  // content in production. SoccerNews verified live and updating hourly.
  { id: "soccernews", name: "SoccerNews", url: "https://www.soccernews.com/feed" },
  // Occasionally carries NFL/other-sport stories mixed into the same feed —
  // urlExcludes drops those rather than keeping them as false "football" news.
  { id: "101gg", name: "101 Great Goals", url: "https://www.101greatgoals.com/feed", urlExcludes: "/nfl/" },
];

/** Feed list exposed to the client so the source-switcher UI can be built
 *  from this file, not hand-duplicated in the frontend. */
export function getAvailableSources() {
  return RSS_FEEDS.map((f) => ({ id: f.id, name: f.name }));
}

const FETCH_TIMEOUT_MS = 6000;

async function fetchWithTimeout(url, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** One retry after a short pause — news sites occasionally return a
 *  transient error (rate-limit, brief hiccup) that succeeds a moment
 *  later, so a single failure shouldn't permanently drop that source. */
async function fetchWithRetry(url, opts = {}) {
  try {
    const res = await fetchWithTimeout(url, opts);
    if (res.ok) return res;
    throw new Error(`responded ${res.status}`);
  } catch (err) {
    await new Promise((r) => setTimeout(r, 400));
    return fetchWithTimeout(url, opts);
  }
}

function decodeEntities(str) {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .trim();
}

function tagText(block, tag) {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeEntities(match[1]) : "";
}

function tagAttr(block, tag, attr) {
  const match = block.match(new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']+)["']`, "i"));
  return match ? match[1] : "";
}

function stripHtml(str) {
  return str.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

/** Minimal, dependency-free RSS 2.0 parser — good enough for standard
 *  <item><title>/<link>/<pubDate> feeds like BBC Sport's, without pulling
 *  in an XML parsing package for a single serverless function. */
function parseRss(xml, sourceName) {
  const items = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  return items.map((block, i) => {
    const headline = tagText(block, "title");
    const url = tagText(block, "link");
    const pubDateRaw = tagText(block, "pubDate");
    const publishedAt = pubDateRaw ? new Date(pubDateRaw).toISOString() : new Date().toISOString();
    const descriptionRaw = tagText(block, "description") || tagText(block, "content:encoded");
    const snippet = stripHtml(descriptionRaw).slice(0, 220);
    // Different feeds put the image in different places — check each in
    // order of how common/reliable it is, and fall back to an <img> tag
    // buried in the raw description HTML as a last resort.
    const image =
      tagAttr(block, "media:thumbnail", "url") ||
      tagAttr(block, "enclosure", "url") ||
      tagAttr(block, "media:content", "url") ||
      (descriptionRaw.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1] ||
      null;
    return {
      id: `rss-${sourceName}-${i}-${publishedAt}`,
      headline,
      source: sourceName,
      url,
      publishedAt,
      league: null,
      team: null,
      snippet: snippet || null,
      image,
    };
  }).filter((item) => item.headline);
}

function matchesFilters(item, filters) {
  const { team, league, competition, country } = filters;
  const needle = [team, league, competition, country].filter(Boolean).map((s) => s.toLowerCase());
  if (needle.length === 0) return true;
  const haystack = item.headline.toLowerCase();
  return needle.some((n) => haystack.includes(n));
}

/** RSS provider — no API key required, works out of the box. */
export const rssProvider = {
  id: "rss",
  name: "RSS (BBC, Sky Sports, Guardian, Football365, SoccerNews, 101 Great Goals)",
  requiresApiKey: false,
  async fetchArticles(filters) {
    // If the caller asked for one specific source (source switcher in the
    // UI), only fetch that feed — faster, and avoids diluting a single
    // source's headlines with everyone else's once merged.
    const feedsToFetch = filters.source && filters.source !== "all"
      ? RSS_FEEDS.filter((f) => f.id === filters.source)
      : RSS_FEEDS;

    // Fetch every feed in parallel, not one-at-a-time — with several feeds
    // each allowed up to FETCH_TIMEOUT_MS, a sequential loop could take Nx
    // as long as the slowest single feed, which is exactly what was causing
    // "News request timed out" even when most feeds were fine. Promise.
    // allSettled means one slow/dead feed can't hold up the others, and the
    // whole thing takes as long as the SLOWEST feed, not the SUM of all of them.
    const feedResults = await Promise.allSettled(
      feedsToFetch.map(async (feed) => {
        // A generic, browser-like User-Agent — not a bot-labeled one. Several
        // enterprise news sites (Sky in particular) run bot-detection that
        // specifically flags/blocks unrecognized "Bot" User-Agents while
        // letting ordinary browser traffic through untouched, which was
        // causing Sky Sports to fail consistently (not intermittently).
        const res = await fetchWithRetry(feed.url, {
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36" },
        });
        if (!res.ok) throw new Error(`${feed.name} responded ${res.status}`);
        const xml = await res.text();
        let items = parseRss(xml, feed.name);
        // Some feeds (e.g. Sky Sports' "football" RSS ID) are actually a
        // mixed general-sports feed — urlIncludes keeps only the items
        // whose article link is really in the football section.
        if (feed.urlIncludes) items = items.filter((item) => item.url && item.url.includes(feed.urlIncludes));
        if (feed.urlExcludes) items = items.filter((item) => !item.url || !item.url.includes(feed.urlExcludes));
        return items;
      })
    );
    const results = [];
    for (const r of feedResults) {
      if (r.status === "fulfilled") results.push(...r.value);
      // a rejected feed just contributes nothing — the others still show up
    }
    // In "all sources" mode, one bad feed silently contributing nothing is
    // correct (that's the whole point of Promise.allSettled here). But when
    // the caller asked for exactly ONE source and it failed, swallowing
    // that error meant api/news.js couldn't tell the difference between
    // "this source genuinely has nothing" and "this source's fetch failed" —
    // which showed the misleading "No API key configured" message for a
    // pure RSS source that never needed a key. Surface it as a real error
    // in that specific case so the right message gets shown instead.
    if (feedsToFetch.length === 1 && results.length === 0) {
      throw new Error(`${feedsToFetch[0].name} isn't returning any current headlines right now`);
    }
    const filtered = results.filter((item) => matchesFilters(item, filters));
    const pool = filtered.length ? filtered : results;
    // Sort by recency BEFORE slicing — otherwise whichever feed is listed
    // first (and has the most items, e.g. BBC) fills the entire limit by
    // itself before the other sources are ever considered.
    return pool
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
      .slice(0, filters.limit || 8);
  },
};

/** football-data.org provider — richer, structured data (real competition
 *  and team names), but requires a free API key. Only activates if
 *  FOOTBALL_DATA_API_KEY is set; safe to leave unconfigured. */
export const footballDataProvider = {
  id: "football-data",
  name: "football-data.org",
  requiresApiKey: true,
  async fetchArticles(filters) {
    const apiKey = process.env.FOOTBALL_DATA_API_KEY;
    if (!apiKey) return [];
    try {
      // football-data.org's free tier exposes matches, not a dedicated news
      // endpoint — we surface recent/upcoming fixtures as "news" items,
      // which still satisfies headline/source/time and team/league/country
      // filtering with real structured data.
      const res = await fetchWithTimeout("https://api.football-data.org/v4/matches", {
        headers: { "X-Auth-Token": apiKey },
      });
      if (!res.ok) return [];
      const data = await res.json();
      const matches = Array.isArray(data.matches) ? data.matches : [];
      const items = matches.map((m) => ({
        id: `fd-${m.id}`,
        headline: `${m.homeTeam?.name || "TBD"} vs ${m.awayTeam?.name || "TBD"} — ${m.competition?.name || "Football"}`,
        source: "football-data.org",
        url: null,
        publishedAt: m.utcDate || new Date().toISOString(),
        league: m.competition?.name || null,
        team: null,
        snippet: m.status ? `Status: ${m.status.replace(/_/g, " ").toLowerCase()}` : null,
        image: m.homeTeam?.crest || m.competition?.emblem || null,
      }));
      const filtered = items.filter((item) => matchesFilters(item, filters));
      return (filtered.length ? filtered : items).slice(0, filters.limit || 8);
    } catch {
      return [];
    }
  },
};

/** Curated placeholder headlines — used when no provider returns anything
 *  (no API key configured, all feeds unreachable, etc.) so the feature
 *  always has something to show instead of a dead end. */
export const MOCK_ARTICLES = [
  { id: "mock-1", headline: "Arsenal close in on move for in-demand striker", source: "Example Sports Wire", url: null, publishedAt: new Date().toISOString(), league: "Premier League", team: "Arsenal", snippet: "Sources close to the club suggest a deal could be finalised before the window closes, with personal terms already understood to be agreed.", image: null },
  { id: "mock-2", headline: "Real Madrid confirm injury boost ahead of Clasico", source: "Example Sports Wire", url: null, publishedAt: new Date(Date.now() - 3600e3).toISOString(), league: "La Liga", team: "Real Madrid", snippet: "The club's medical staff gave an encouraging update in Friday's press conference, easing fears over the player's fitness for the weekend.", image: null },
  { id: "mock-3", headline: "Manchester City boss faces selection dilemma", source: "Example Sports Wire", url: null, publishedAt: new Date(Date.now() - 7200e3).toISOString(), league: "Premier League", team: "Manchester City", snippet: "With three players returning from injury this week, the manager hinted at a shake-up to the starting lineup for Sunday's fixture.", image: null },
  { id: "mock-4", headline: "Bayern Munich set sights on Champions League run", source: "Example Sports Wire", url: null, publishedAt: new Date(Date.now() - 10800e3).toISOString(), league: "Bundesliga", team: "Bayern Munich", snippet: "A strong start to the group stage has fans and pundits alike talking about a serious title challenge this season.", image: null },
  { id: "mock-5", headline: "Serie A title race tightens after weekend results", source: "Example Sports Wire", url: null, publishedAt: new Date(Date.now() - 14400e3).toISOString(), league: "Serie A", team: null, snippet: "A cluster of upsets over the weekend has left just two points separating the top four sides heading into the international break.", image: null },
];

export function getMockArticles(filters) {
  const filtered = MOCK_ARTICLES.filter((item) => matchesFilters(item, filters));
  return (filtered.length ? filtered : MOCK_ARTICLES).slice(0, filters.limit || 8);
}

export const PROVIDERS = [footballDataProvider, rssProvider];
