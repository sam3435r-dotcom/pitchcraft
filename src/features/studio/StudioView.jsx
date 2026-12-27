import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight, X, Menu, TrendingUp, Sparkles, PlayCircle, Trash2, Bookmark, XCircle, RefreshCw, AlertTriangle, Copy, FileText, FileDown, Download, Heart, Repeat, CalendarDays, Hash
} from "lucide-react";
import { fetchFootballNews, fetchUpcomingFixtures, formatNewsForPrompt } from "../../services/newsService.js";
import { generateContentStream, GROQ_MODEL } from "../../services/aiService.js";
import {
  loadVoiceMemory, saveVoiceMemory, resetVoiceMemory,
  recordPromptSignal, recordLikedExample, recordEditSignal, formatVoiceContextForPrompt,
} from "../../lib/voiceMemory.js";
import { useApp } from "../../core/AppContext.jsx";
import { useEscapeKey } from "../../lib/hooks.js";
import { CATEGORIES, BONUS_TOOLS, THINKING_MESSAGES, HASHTAGS, KNOWN_CLUBS } from "./categories.js";
import { usageBucketFor } from "../../core/usage.js";
import { nextId } from "../../lib/idGenerator.js";
import { SectionLabel } from "../../components/SectionLabel.jsx";
import { BLUE, SUBTEXT, BG_SOFT, glassCard, TEXT, gradText, gradBtn, CARD_BORDER, GREEN, OVERLAY_4, OVERLAY_5, OVERLAY_6 } from "../../theme/tokens.js";
import { ApiConfigPanel } from "./ApiConfigPanel.jsx";
import { VoiceProfilePanel } from "./VoiceProfilePanel.jsx";
import { NewsPanel } from "../news/NewsPanel.jsx";
import { IconButton } from "../../components/IconButton.jsx";
import { OutputCard } from "./OutputCard.jsx";
import { StreamingPreviewCard } from "./StreamingPreviewCard.jsx";
import { Skeleton } from "../../components/Skeleton.jsx";
import { GuideCTA } from "../dashboard/GuideCTA.jsx";
import { HistoryPanel } from "../history/HistoryPanel.jsx";
import { PanelBlock } from "../../components/PanelBlock.jsx";

const DEMO_SAMPLE_TOPIC = "Arsenal close to signing Viktor Gyokeres on a five-year deal";

const DEMO_SAMPLE_POSTS = [
  "If Arsenal actually land Gyokeres, every low block in the Premier League just lost its favorite weekend plan. Physical, ruthless in the box, and actually attacks the near post. #Arsenal #AFC",
  "People keep debating the fee for Gyokeres like goals don't cost a premium in 2026. You either pay for a proven 9 or spend another season explaining why xG won the match. #TransferNews",
  "One striker signing doesn't guarantee a title—unless your squad has spent two years missing only the guy who finishes cutbacks on sight. Gyokeres might be that exact piece. #AFC",
  "Rival fans laughing at the Gyokeres links are the same ones who laughed before Saliba played a minute. Remember this tweet in October. #PremierLeague #Arsenal",
  "Gyokeres + Saka + Odegaard running transitions at the Emirates is going to give centre-backs nightmares before the team sheet even drops. #AFC #Gunners",
];

export function StudioView() {
  const {
    user, isGuest, guestTrialsLeft, GUEST_TRIAL_LIMIT, openAuthModal,
    apiKey, setApiKey, groqModel, setGroqModel, showApiConfig, setShowApiConfig,
    engineMode, setEngineMode, isGenerating, setIsGenerating,
    history, addHistoryEntry, removeHistoryEntry,
    favorites, toggleFavoritePost,
    savedPrompts, addSavedPrompt, removeSavedPrompt,
    canUse, consumeUsage, openUpgradeModal, showToast, trackEvent,
    pendingRestore, setPendingRestore,
  } = useApp();

  const [voiceProfile, setVoiceProfile] = useState(() => loadVoiceMemory(user?.id));
  const [showVoicePanel, setShowVoicePanel] = useState(false);
  const originalPostTextRef = useRef(new Map());
  const editTimerRef = useRef(null);

  useEffect(() => {
    setVoiceProfile(loadVoiceMemory(user?.id));
  }, [user?.id]);

  useEffect(() => () => clearTimeout(editTimerRef.current), []);

  function handleToggleVoiceTag(tagId) {
    setVoiceProfile((prev) => {
      const current = prev.selectedTags || [];
      const nextTags = current.includes(tagId)
        ? current.filter((t) => t !== tagId)
        : [...current, tagId];
      const next = { ...prev, selectedTags: nextTags };
      saveVoiceMemory(user?.id, next);
      return next;
    });
  }

  function handleChangeVoiceNotes(notes) {
    setVoiceProfile((prev) => {
      const next = { ...prev, customInstructions: notes };
      saveVoiceMemory(user?.id, next);
      return next;
    });
  }

  function handleResetVoice() {
    const fresh = resetVoiceMemory(user?.id);
    setVoiceProfile(fresh);
    showToast("Evolving voice memory reset.", "info");
  }

  const [activeCategory, setActiveCategory] = useState("transfer");
  const [prompt, setPrompt] = useState("");
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const [results, setResults] = useState([]);
  const [isDemoResults, setIsDemoResults] = useState(false);
  const [regeneratingIdx, setRegeneratingIdx] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  useEscapeKey(mobileNavOpen, () => setMobileNavOpen(false));
  useEscapeKey(mobilePanelOpen, () => setMobilePanelOpen(false));
  const outputRef = useRef(null);

  const [showNewsPanel, setShowNewsPanel] = useState(true);
  const [newsFilters, setNewsFilters] = useState({ team: "", league: "", competition: "", country: "", source: "all" });
  const [newsArticles, setNewsArticles] = useState([]);
  const [newsSource, setNewsSource] = useState(null);
  const [newsAvailableSources, setNewsAvailableSources] = useState([]);
  const [newsNote, setNewsNote] = useState(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsError, setNewsError] = useState(null);
  const [useNewsContext, setUseNewsContext] = useState(false);

  const [fixtures, setFixtures] = useState([]);
  const [fixturesConfigured, setFixturesConfigured] = useState(true);
  const [fixturesNote, setFixturesNote] = useState(null);

  useEffect(() => {
    fetchUpcomingFixtures({ limit: 6 }).then((result) => {
      setFixtures(result.fixtures);
      setFixturesConfigured(result.configured);
      setFixturesNote(result.note || result.error || null);
    });
  }, []);

  const trendingClubs = useMemo(() => {
    if (!newsArticles.length) return [];
    const counts = new Map();
    for (const article of newsArticles) {
      const text = `${article.headline} ${article.snippet || ""}`;
      for (const club of KNOWN_CLUBS) {
        if (text.includes(club)) counts.set(club, (counts.get(club) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([club]) => club);
  }, [newsArticles]);

  const TRANSFER_KEYWORDS = ["transfer", "sign", "signing", "signs", "move", "deal", "loan", "bid", "medical", "release clause", "join", "linked"];
  const transferRumours = useMemo(() => {
    if (!newsArticles.length) return [];
    return newsArticles
      .filter((a) => {
        const text = `${a.headline} ${a.snippet || ""}`.toLowerCase();
        return TRANSFER_KEYWORDS.some((k) => text.includes(k));
      })
      .slice(0, 6)
      .map((a) => a.headline);
  }, [newsArticles]);

  function insertHashtag(tag) {
    setPrompt((p) => (p ? `${p.trim()} ${tag}` : tag));
    document.getElementById("prompt-box")?.focus();
  }

  const fixtureLabels = fixtures.map((f) => f.label + (f.kickoff ? ` — ${new Date(f.kickoff).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : ""));
  const fixturesEmptyText = fixturesConfigured ? "No upcoming fixtures found." : (fixturesNote || "Needs a football-data.org API key — see Settings.");
  const trendingClubsEmptyText = "Trending clubs will appear once today's headlines load.";
  const transferRumoursEmptyText = "Transfer rumours will appear once today's headlines load.";

  async function loadNews(skipCache) {
    setNewsLoading(true);
    setNewsError(null);
    const result = await fetchFootballNews({ ...newsFilters, limit: 6, skipCache });
    setNewsArticles(result.articles);
    setNewsSource(result.source);
    setNewsAvailableSources(result.availableSources || []);
    setNewsNote(result.note);
    setNewsError(result.error);
    setNewsLoading(false);
    return result;
  }

  useEffect(() => {
    loadNews(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newsFilters.team, newsFilters.league, newsFilters.competition, newsFilters.country, newsFilters.source]);

  useEffect(() => {
    const interval = setInterval(() => loadNews(true), 5 * 60 * 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newsFilters.team, newsFilters.league, newsFilters.competition, newsFilters.country, newsFilters.source]);

  const favoritedIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  const activeCatObj = useMemo(
    () => CATEGORIES.find((c) => c.id === activeCategory) || BONUS_TOOLS.find((c) => c.id === activeCategory) || CATEGORIES[1],
    [activeCategory]
  );

  useEffect(() => {
    if (!isGenerating) return;
    setThinkingIdx(0);
    const t = setInterval(() => setThinkingIdx((i) => (i + 1) % THINKING_MESSAGES.length), 500);
    return () => clearInterval(t);
  }, [isGenerating]);

  useEffect(() => {
    if (!pendingRestore) return;
    restoreHistory(pendingRestore);
    setPendingRestore(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRestore, setPendingRestore]);

  const [streamingIdx, setStreamingIdx] = useState(null);
  const [streamingText, setStreamingText] = useState("");
  const abortControllerRef = useRef(null);

  useEffect(() => {
    return () => abortControllerRef.current?.abort();
  }, []);

  const runGenerate = useCallback(async (overridePrompt) => {
    const text = overridePrompt !== undefined ? overridePrompt : prompt;
    const category = activeCategory;
    const bucket = usageBucketFor(category);
   if (!canUse(bucket)) {
      if (isGuest) openAuthModal("signup", "trials_done");
      else openUpgradeModal();
      return;
    }

    setApiError(null);
    setIsDemoResults(false);
    setIsGenerating(true);
    setResults([]);
    setStreamingIdx(0);
    setStreamingText("");

    let newsContext = "";
    if (useNewsContext) {
      const newsResult = newsArticles.length ? { articles: newsArticles, error: newsError } : await loadNews(false);
      if (newsResult.error && !newsResult.articles.length) {
        showToast("Couldn't load football news — generating without it.", "info");
      }
      newsContext = formatNewsForPrompt(newsResult.articles);
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const startedAt = Date.now();
    const liveResults = [];

    const voiceContext = formatVoiceContextForPrompt(voiceProfile);
    const result = await generateContentStream({
      categoryId: category, categoryLabel: activeCatObj.label, input: text, count: 5,
      apiKeyOverride: apiKey, model: groqModel, signal: controller.signal, newsContext, voiceContext,
      onStreamStart: () => setEngineMode("live"),
      onPartial: (idx, partial) => { setStreamingIdx(idx); setStreamingText(partial); },
      onPost: (idx, postText) => {
        const postId = nextId();
        originalPostTextRef.current.set(postId, postText);
        liveResults[idx] = { id: postId, text: postText, edited: false };
        setResults([...liveResults]);
        setStreamingIdx(idx + 1);
        setStreamingText("");
      },
    });

    abortControllerRef.current = null;
    const durationMs = Date.now() - startedAt;
    const { posts, source, error, code, aborted } = result;
    const live = source === "groq";

    if (aborted) {
      showToast("Generation stopped.", "info");
    } else if (error) {
      setApiError(error);
      showToast(error, "error");
      if (code === "INVALID_KEY") setShowApiConfig(true);
    }

    const finalPosts = posts && posts.length ? posts : liveResults.filter(Boolean).map((p) => p.text);
    const built = finalPosts.map((t, i) => {
      if (liveResults[i]) return liveResults[i];
      const postId = nextId();
      originalPostTextRef.current.set(postId, t);
      return { id: postId, text: t, edited: false };
    });

    setResults(built);
    setStreamingIdx(null);
    setStreamingText("");
    setEngineMode(live ? "live" : error ? "error" : "simulated");
    setIsGenerating(false);
    trackEvent("generation_completed", { category: activeCategory, mode: live ? source : error ? "error" : "simulated", count: built.length });

    if (built.length > 0) {
      setVoiceProfile(recordPromptSignal(user?.id, { prompt: text, categoryId: category }));
      await consumeUsage(bucket);
      const entry = {
        id: nextId(), categoryId: category, input: text.trim(),
        posts: built.map((p) => p.text),
        model: live ? (groqModel || GROQ_MODEL) : "mock",
        durationMs,
        createdAt: new Date().toISOString(),
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      addHistoryEntry(entry);
    }
    setTimeout(() => outputRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  },[prompt, activeCategory, activeCatObj, apiKey, groqModel, voiceProfile, user?.id, isGuest, canUse, consumeUsage, openAuthModal, openUpgradeModal, setEngineMode, setIsGenerating, addHistoryEntry, setShowApiConfig, showToast, useNewsContext, newsArticles, newsError, trackEvent]);

  function loadDemo() {
    setActiveCategory("transfer");
    setPrompt(DEMO_SAMPLE_TOPIC);
    setApiError(null);
    setIsDemoResults(true);
    const demoPosts = DEMO_SAMPLE_POSTS.map((text) => {
      const postId = nextId();
      originalPostTextRef.current.set(postId, text);
      return { id: postId, text, edited: false };
    });
    setResults(demoPosts);
    showToast("Sample preview loaded — enter your own topic to generate live posts.", "info");
    setTimeout(() => outputRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }

  function cancelGenerate() {
    abortControllerRef.current?.abort();
  }

  async function regenerateOne(index) {
    if (regeneratingIdx !== null) return; // prevent overlapping regenerate calls (usage-tracking race condition)
    const bucket = usageBucketFor(activeCategory);
    if (!canUse(bucket)) {
      if (isGuest) openAuthModal("signup", "trials_done");
      else openUpgradeModal();
      return;
    }
    setApiError(null);
    setIsDemoResults(false);
    setRegeneratingIdx(index);
    const avoid = results.map((r) => r.text);

    const voiceContext = formatVoiceContextForPrompt(voiceProfile);
    let liveText = null;
    const result = await generateContentStream({
      categoryId: activeCategory, categoryLabel: activeCatObj.label, input: prompt, count: 1,
      avoid: avoid[index] ? [avoid[index]] : [], apiKeyOverride: apiKey, model: groqModel, voiceContext,
      onPartial: (_idx, partial) => {
        liveText = partial;
        setResults((prev) => { const next = [...prev]; if (next[index]) next[index] = { ...next[index], text: partial || next[index].text }; return next; });
      },
    });

    if (result.error) {
      setApiError(result.error);
      showToast(result.error, "error");
      if (result.code === "INVALID_KEY") setShowApiConfig(true);
      setEngineMode("error");
    } else {
      setEngineMode(result.source === "groq" ? "live" : "simulated");
    }
    const finalText = result.posts?.[0] || liveText || avoid[index];
    setResults((prev) => {
      const next = [...prev];
      const existing = next[index];
      if (existing) originalPostTextRef.current.set(existing.id, finalText);
      next[index] = { ...existing, text: finalText, edited: false };
      return next;
    });
    await consumeUsage(bucket);
    setRegeneratingIdx(null);
  }

  function editPost(index, value) {
    let postId = null;
    setResults((prev) => {
      const next = [...prev];
      if (!next[index]) return prev;
      postId = next[index].id;
      next[index] = { ...next[index], text: value, edited: true };
      return next;
    });
    clearTimeout(editTimerRef.current);
    editTimerRef.current = setTimeout(() => {
      const original = postId ? originalPostTextRef.current.get(postId) : null;
      if (original && original !== value) {
        setVoiceProfile(recordEditSignal(user?.id, original, value));
      }
    }, 900);
  }

  function toggleSaved(index) {
    const post = results[index];
    if (!post) return;
    const existing = savedPrompts.find((p) => p.text === post.text);
    if (existing) {
      removeSavedPrompt(existing.id);
    } else {
      addSavedPrompt(post.text);
      setVoiceProfile(recordLikedExample(user?.id, post.text));
    }
  }

  function toggleFavorite(index) {
    const post = results[index];
    if (!post) return;
    const alreadyFav = favorites.some((f) => f.id === post.id);
    toggleFavoritePost(post, activeCategory);
    if (!alreadyFav) {
      setVoiceProfile(recordLikedExample(user?.id, post.text));
    }
  }
function clearAll() {
    setResults([]);
    setIsDemoResults(false);
    setPrompt("");
  }

  function restoreHistory(entry) {
    setActiveCategory(entry.categoryId);
    setPrompt(entry.input);
    setIsDemoResults(false);
    setResults(entry.posts.map((t) => ({ id: nextId(), text: t, edited: false })));;
    setTimeout(() => outputRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }

  function deleteHistoryEntry(id) {
    removeHistoryEntry(id);
  }

  function copyAllResults() {
    if (!results.length) return;
    const body = results.map((r, i) => `${i + 1}. ${r.text}`).join("\n\n");
    navigator.clipboard?.writeText(body).catch(() => {});
    showToast("All posts copied to clipboard.", "success");
  }

  function downloadAs(kind) {
    if (!results.length) return;
    const body = results.map((r, i) => `${i + 1}. ${r.text}`).join("\n\n");
    if (kind === "pdf") {
      const w = window.open("", "_blank");
      if (!w) return;
      w.document.write(`<html><head><title>Pitchcraft — Export</title></head>
        <body style="font-family: -apple-system, sans-serif; padding:40px; white-space:pre-wrap; line-height:1.6;">
        <h2>${activeCatObj.label} — Generated Posts</h2>${body.replace(/\n/g, "<br/>")}
        </body></html>`);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 300);
      return;
    }
    const ext = kind === "md" ? "md" : "txt";
    const content = kind === "md"
      ? `# ${activeCatObj.label} — Generated Posts\n\n` + results.map((r, i) => `**${i + 1}.** ${r.text}`).join("\n\n")
      : `${activeCatObj.label} — Generated Posts\n\n` + body;
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `football-posts.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-[1400px] mx-auto px-4 md:px-6 grid grid-cols-1 lg:grid-cols-[240px_1fr_280px] gap-6 pb-24 pt-6">
      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <SectionLabel>Content Categories</SectionLabel>
          <nav className="space-y-1" data-tour="categories">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = c.id === activeCategory;
              return (
                <button
                  key={c.id} onClick={() => setActiveCategory(c.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-all duration-200"
                  style={{ background: active ? "rgba(30,158,90,0.12)" : "transparent", color: active ? BLUE : SUBTEXT, border: active ? "1px solid rgba(30,158,90,0.3)" : "1px solid transparent" }}
                  onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = OVERLAY_4; }}
                  onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}
                >
                  <Icon size={16} />
                  <span className="font-medium">{c.label}</span>
                  {active && <ChevronRight size={14} className="ml-auto" />}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60" onClick={() => setMobileNavOpen(false)} />
            <motion.div className="absolute left-0 top-0 h-full w-72 p-5 overflow-y-auto" style={{ background: BG_SOFT }} initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", damping: 26 }}>
              <div className="flex items-center justify-between mb-5">
                <span className="font-bold">Categories</span>
                <button onClick={() => setMobileNavOpen(false)} style={{ color: SUBTEXT }}><X size={20} /></button>
              </div>
              <nav className="space-y-1">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon;
                  const active = c.id === activeCategory;
                  return (
                    <button key={c.id} onClick={() => { setActiveCategory(c.id); setMobileNavOpen(false); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm" style={{ background: active ? "rgba(30,158,90,0.12)" : "transparent", color: active ? BLUE : SUBTEXT }}>
                      <Icon size={16} /> <span className="font-medium">{c.label}</span>
                    </button>
                  );
                })}
              </nav>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="min-w-0">
        <div className="lg:hidden flex items-center gap-2 mb-4">
          <button data-tour="categories" onClick={() => setMobileNavOpen(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium" style={{ ...glassCard, color: TEXT }}><Menu size={14} /> Categories</button>
          <button data-tour="side-panel" onClick={() => setMobilePanelOpen(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium" style={{ ...glassCard, color: TEXT }}><TrendingUp size={14} /> Trending</button>
        </div>

        <section className="relative rounded-[24px] overflow-hidden mb-8 px-6 py-10 md:px-10 md:py-14 text-center" style={glassCard}>
          <div className="absolute inset-0 -z-10" style={{ background: "radial-gradient(circle at 50% 0%, rgba(30,158,90,0.18), transparent 60%)" }} />
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <p className="text-xs md:text-sm font-semibold tracking-wide mb-3" style={{ color: SUBTEXT }}>
              Pitchcraft — Unlock Your Football Influence
            </p>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4 leading-tight">
              Viral Ideas,<br />Instant <span style={gradText}>Scripts</span>
            </h1>
            <p className="max-w-xl mx-auto text-sm md:text-base mb-7" style={{ color: SUBTEXT }}>
              Find your voice with curated daily football prompts, from breaking news to tactical threads. Generate complete scripts for reels, X-threads, and posts that build your football brand from zero.
            </p>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <button onClick={() => document.getElementById("prompt-box")?.focus()} className="px-6 py-3 rounded-xl font-semibold text-sm text-white flex items-center gap-2 transition-transform hover:scale-[1.03] active:scale-[0.98]" style={gradBtn}>
                <Sparkles size={16} /> Generate Content
              </button>
              <button onClick={loadDemo} className="px-6 py-3 rounded-xl font-semibold text-sm flex items-center gap-2 transition-colors duration-200" style={{ border: `1px solid ${CARD_BORDER}`, color: TEXT }} onMouseEnter={(e) => (e.currentTarget.style.background = OVERLAY_5)} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                <PlayCircle size={16} /> Watch Demo
              </button>
            </div>
          </motion.div>
        </section>

        <div data-tour="api-config">
          <ApiConfigPanel
            apiKey={apiKey} setApiKey={setApiKey}
            model={groqModel} setModel={setGroqModel}
            open={showApiConfig} onToggle={() => setShowApiConfig((v) => !v)}
            connected={!!apiKey.trim()}
          />
        </div>

        <VoiceProfilePanel
          profile={voiceProfile}
          onToggleTag={handleToggleVoiceTag}
          onChangeNotes={handleChangeVoiceNotes}
          onReset={handleResetVoice}
          open={showVoicePanel}
          onToggle={() => setShowVoicePanel((v) => !v)}
        />

        <NewsPanel
          open={showNewsPanel} onToggle={() => setShowNewsPanel((v) => !v)}
          filters={newsFilters} setFilters={setNewsFilters}
          articles={newsArticles} source={newsSource} availableSources={newsAvailableSources} note={newsNote}
          loading={newsLoading} error={newsError} onRetry={() => loadNews(true)}
          useContext={useNewsContext} setUseContext={setUseNewsContext}
        />

        <section data-tour="prompt" className="rounded-[20px] p-5 md:p-6 mb-8" style={glassCard}>
          <div className="flex items-center gap-2 mb-3">
            <activeCatObj.icon size={16} style={{ color: BLUE }} />
            <span className="text-sm font-semibold">{activeCatObj.label}</span>
          </div>
          <textarea
            id="prompt-box" value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder="What happened in football today? e.g. Arsenal signs Viktor Gyokeres." rows={3}
            className="w-full bg-transparent resize-none outline-none text-[15px] placeholder:opacity-50" style={{ color: TEXT }}
          />
          <div className="flex items-center justify-between mt-3 pt-3 flex-wrap gap-3" style={{ borderTop: `1px solid ${CARD_BORDER}` }}>
            <div className="flex items-center gap-2 flex-wrap text-xs" style={{ color: SUBTEXT }}>
              <span>{prompt.length} characters</span>
              {isGuest && guestTrialsLeft > 0 && (
                <span>
                  · <strong style={{ color: BLUE }}>{guestTrialsLeft} of {GUEST_TRIAL_LIMIT}</strong> free {guestTrialsLeft === 1 ? "try" : "tries"} left
                </span>
              )}
              {isGuest && guestTrialsLeft === 0 && (
                <button
                  type="button"
                  onClick={() => openAuthModal("signup", "trials_done")}
                  className="font-semibold underline underline-offset-2"
                  style={{ color: GREEN }}
                >
                  · Sign up to keep drafts &amp; keep creating
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {(prompt.length > 0 || results.length > 0) && (
                <button
                  onClick={clearAll}
                  disabled={isGenerating}
                  className="px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-1.5 transition-colors duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ color: SUBTEXT, border: `1px solid ${CARD_BORDER}` }}
                  onMouseEnter={(e) => { if (!isGenerating) { e.currentTarget.style.color = "#F87171"; e.currentTarget.style.borderColor = "rgba(248,113,113,0.4)"; } }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = SUBTEXT; e.currentTarget.style.borderColor = CARD_BORDER; }}
                >
                  <Trash2 size={14} /> Clear
                </button>
              )}
              {prompt.trim().length > 0 && (
                <button
                  onClick={() => addSavedPrompt(prompt)}
                  disabled={isGenerating}
                  className="px-4 py-2.5 rounded-xl font-medium text-sm flex items-center gap-1.5 transition-colors duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ color: SUBTEXT, border: `1px solid ${CARD_BORDER}` }}
                  onMouseEnter={(e) => { if (!isGenerating) { e.currentTarget.style.color = BLUE; e.currentTarget.style.borderColor = "rgba(30,158,90,0.4)"; } }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = SUBTEXT; e.currentTarget.style.borderColor = CARD_BORDER; }}
                  title="Save this prompt for later"
                >
                  <Bookmark size={14} /> Save Prompt
                </button>
              )}
              {isGenerating ? (
                <button onClick={cancelGenerate} className="px-6 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-colors duration-200" style={{ background: "rgba(248,113,113,0.12)", color: "#F87171", border: "1px solid rgba(248,113,113,0.3)" }}>
                  <XCircle size={16} /> Cancel
                </button>
              ) : null}
              <button data-tour="generate" onClick={() => runGenerate()} disabled={isGenerating} className="px-6 py-2.5 rounded-xl font-semibold text-sm text-white flex items-center gap-2 transition-transform hover:scale-[1.03] active:scale-[0.98] disabled:opacity-70" style={gradBtn}>
                {isGenerating ? (
                  <>
                    <motion.span animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: "linear" }} style={{ display: "flex" }}><RefreshCw size={16} /></motion.span>
                    Generating football content…
                  </>
                ) : (
                  <><Sparkles size={16} /> Generate</>
                )}
              </button>
            </div>
          </div>
          {isGenerating && (
            <div className="mt-3 h-1 rounded-full overflow-hidden" style={{ background: OVERLAY_6 }}>
              <motion.div
                className="h-full rounded-full"
                style={{ backgroundImage: `linear-gradient(90deg, ${BLUE}, ${GREEN})`, width: "40%" }}
                animate={{ x: ["-100%", "250%"] }}
                transition={{ repeat: Infinity, duration: 1.3, ease: "easeInOut" }}
              />
            </div>
          )}
        </section>

        <AnimatePresence>
          {apiError && (
            <motion.div initial={{ opacity: 0, y: -8, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl px-4 py-3 mb-6 flex items-start gap-3 overflow-hidden" role="alert" style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.25)" }}>
              <AlertTriangle size={16} className="shrink-0 mt-0.5" style={{ color: "#F87171" }} aria-hidden="true" />
              <div className="flex-1 text-sm" style={{ color: TEXT }}>{apiError}</div>
              <button onClick={() => runGenerate()} className="text-xs font-semibold underline shrink-0" style={{ color: "#F87171" }}>Retry</button>
              <button onClick={() => setApiError(null)} aria-label="Dismiss error" style={{ color: SUBTEXT }}><X size={16} /></button>
            </motion.div>
          )}
        </AnimatePresence>

        <section ref={outputRef}>
          {(isGenerating || results.length > 0) && (
            <SectionLabel
              right={
                results.length > 0 ? (
                  <div className="flex items-center gap-2">
                    {!isGenerating && isDemoResults && (
                      <span className="text-[10px] font-medium px-2 py-1 rounded-full normal-case tracking-normal" style={{ background: "rgba(212,167,44,0.14)", color: GREEN }}>
                        Sample preview — no trial used
                      </span>
                    )}
                    {!isGenerating && !isDemoResults && (engineMode === "simulated" || engineMode === "error") && (
                      <span className="text-[10px] font-medium px-2 py-1 rounded-full normal-case tracking-normal" style={{ background: "rgba(251,191,36,0.1)", color: "#FBBF24" }}>
                        Offline draft — not from Groq
                      </span>
                    )}
                    {!isGenerating && <IconButton icon={Copy} label="Copy All" onClick={copyAllResults} />}
                    <IconButton icon={FileText} label="TXT" onClick={() => downloadAs("txt")} />
                    <IconButton icon={FileDown} label="MD" onClick={() => downloadAs("md")} />
                    <IconButton icon={Download} label="PDF" onClick={() => downloadAs("pdf")} />
                  </div>
                ) : null
              }
            >
              Generated Posts
            </SectionLabel>
          )}

          {isGenerating && (
            <motion.div key={thinkingIdx} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-xs mb-4 flex items-center gap-2" style={{ color: GREEN }}>
              <Sparkles size={12} /> Generating football content… {THINKING_MESSAGES[thinkingIdx]}
            </motion.div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <AnimatePresence mode="popLayout">
              {results.map((post, i) => (
                <OutputCard
                  key={post.id} post={post} index={i}
                  saved={savedPrompts.some((p) => p.text === post.text)} favorited={favoritedIds.has(post.id)}
                  onChange={editPost} onSave={toggleSaved} onFavorite={toggleFavorite}
                  onRegenerate={regenerateOne} regenerating={regeneratingIdx === i} anyRegenerating={regeneratingIdx !== null}
                  onCopied={() => showToast("Copied to clipboard.", "success")}
                  isDemo={isDemoResults}
                />
                
              ))}
              {isGenerating && streamingIdx !== null && streamingIdx < 5 && (
                <StreamingPreviewCard key="streaming-preview" text={streamingText} index={streamingIdx} />
              )}
              {isGenerating && Array.from({ length: Math.max(0, 5 - results.length - (streamingIdx !== null && streamingIdx < 5 ? 1 : 0)) }).map((_, i) => (
                <Skeleton key={`sk-${i}`} index={i} />
              ))}
            </AnimatePresence>
          </div>

          {!isGenerating && results.length === 0 && (
            <div className="rounded-[20px] p-10 text-center" style={glassCard}>
              <Sparkles size={22} className="mx-auto mb-3" style={{ color: SUBTEXT }} />
              <p className="text-sm" style={{ color: SUBTEXT }}>Pick a category, describe what happened, and hit Generate — five premium posts land right here.</p>
            </div>
          )}

          {!isGenerating && results.length > 0 && <GuideCTA />}
        </section>

        <section className="mt-10">
          <SectionLabel>Bonus Tools</SectionLabel>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {BONUS_TOOLS.map((t) => {
              const Icon = t.icon;
              const active = t.id === activeCategory;
              return (
                <motion.button
                  key={t.id} whileHover={{ scale: 1.03, y: -2 }} whileTap={{ scale: 0.98 }}
                  onClick={() => { setActiveCategory(t.id); runGenerate(prompt); }}
                  className="rounded-2xl p-4 text-left transition-colors duration-200"
                  style={{ ...glassCard, border: active ? `1px solid rgba(212,167,44,0.35)` : glassCard.border }}
                >
                  <Icon size={17} style={{ color: GREEN }} className="mb-3" />
                  <div className="text-sm font-semibold">{t.label}</div>
                </motion.button>
              );
            })}
          </div>
        </section>
      </main>

      <aside className="hidden lg:block">
        <div className="sticky top-24 space-y-6 max-h-[calc(100vh-7rem)] overflow-y-auto pr-1">
          <div data-tour="history"><HistoryPanel history={history} onRestore={restoreHistory} onDelete={deleteHistoryEntry} /></div>
          {favorites.length > 0 && <PanelBlock icon={Heart} title="Favorites" items={favorites.map((f) => f.text)} accent={GREEN} />}
          <PanelBlock icon={TrendingUp} title="Matchday Trending Clubs" items={trendingClubs} accent={BLUE} emptyText={trendingClubsEmptyText} />
          <PanelBlock icon={Repeat} title="Transfer Rumours" items={transferRumours} accent={GREEN} emptyText={transferRumoursEmptyText} />
          <PanelBlock icon={CalendarDays} title="Upcoming Fixtures" items={fixtureLabels} accent={BLUE} emptyText={fixturesEmptyText} />
          <PanelBlock icon={Hash} title="Popular Hashtags" items={HASHTAGS} accent={GREEN} pill onItemClick={insertHashtag} />
          <div data-tour="saved-prompts">
            <PanelBlock
              icon={Bookmark} title="Saved Prompts" items={savedPrompts} accent={BLUE}
              onItemClick={(p) => { setPrompt(p); document.getElementById("prompt-box")?.focus(); }}
              onItemDelete={removeSavedPrompt}
              emptyText="No saved prompts yet — type one above and hit Save Prompt."
            />
          </div>
        </div>
      </aside>

      <AnimatePresence>
        {mobilePanelOpen && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60" onClick={() => setMobilePanelOpen(false)} />
            <motion.div className="absolute right-0 top-0 h-full w-80 p-5 overflow-y-auto space-y-6" style={{ background: BG_SOFT }} initial={{ x: 300 }} animate={{ x: 0 }} exit={{ x: 300 }} transition={{ type: "spring", damping: 26 }}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold">Trending &amp; History</span>
                <button onClick={() => setMobilePanelOpen(false)} style={{ color: SUBTEXT }}><X size={20} /></button>
              </div>
              <HistoryPanel history={history} onRestore={restoreHistory} onDelete={deleteHistoryEntry} />
              {favorites.length > 0 && <PanelBlock icon={Heart} title="Favorites" items={favorites.map((f) => f.text)} accent={GREEN} />}
              <PanelBlock icon={TrendingUp} title="Matchday Trending Clubs" items={trendingClubs} accent={BLUE} emptyText={trendingClubsEmptyText} />
              <PanelBlock icon={Repeat} title="Transfer Rumours" items={transferRumours} accent={GREEN} emptyText={transferRumoursEmptyText} />
              <PanelBlock icon={CalendarDays} title="Upcoming Fixtures" items={fixtureLabels} accent={BLUE} emptyText={fixturesEmptyText} />
              <PanelBlock icon={Hash} title="Popular Hashtags" items={HASHTAGS} accent={GREEN} pill onItemClick={insertHashtag} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}