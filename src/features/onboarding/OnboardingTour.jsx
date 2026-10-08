// First-time-user guided tour. Self-contained: no new dependencies, no
// network calls, no changes to any existing feature. It only *points at*
// existing UI via `data-tour="..."` attributes and explains it.
//
// Persistence: a per-user localStorage flag (same pattern as the existing
// fc_usage_cache_<userId> / fc_history_cache_<userId> caches), so one
// account finishing the tour can never mark another account as done.

import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { motion } from "framer-motion";
import { HAS_BUILT_IN_KEY } from "../../lib/builtInKey.js";
import { glassCard, SUBTEXT, TEXT, CARD, CARD_BORDER, BLUE, OVERLAY_5, gradBtn } from "../../theme/tokens.js";

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------
const TOUR_DONE_PREFIX = "fc_onboarding_done_";
// Accounts older than this are not treated as "first-time" users, so existing
// beta users aren't suddenly auto-shown a tour (they can still use "Take Tour").
const NEW_ACCOUNT_WINDOW_DAYS = 14;

export function hasCompletedTour(userId) {
  if (!userId) return true; // no user -> never auto-show
  try {
    return localStorage.getItem(TOUR_DONE_PREFIX + userId) === "1";
  } catch {
    return true; // storage unavailable -> fail safe (don't nag on every load)
  }
}

export function markTourCompleted(userId) {
  if (!userId) return;
  try {
    localStorage.setItem(TOUR_DONE_PREFIX + userId, "1");
  } catch {
    // ignore (private browsing, storage full, etc.)
  }
}

export function isNewAccount(createdAt) {
  if (!createdAt) return true;
  const t = new Date(createdAt).getTime();
  if (Number.isNaN(t)) return true;
  return Date.now() - t < NEW_ACCOUNT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

// ---------------------------------------------------------------------------
// Steps. `targets` = data-tour values to try, in order; the first one that is
// actually visible wins (e.g. the sidebar on desktop, a button on mobile).
// No visible target -> the step is shown as a centered card.
// ---------------------------------------------------------------------------
const STEPS = [
  {
    id: "welcome",
    title: "Welcome to PitchCraft 👋",
    text: "Your AI workspace for creating football content faster.",
    targets: null,
  },
  HAS_BUILT_IN_KEY
    ? {
        // The site ships with its own Groq key, so users don't need one.
        id: "api-key",
        title: "Your AI is ready ✅",
        text: "PitchCraft is already connected to Groq for you, so you can start generating right away.",
        hint: "Have your own Groq API key? You can add it here as an optional extra.",
        targets: ["api-config"],
        toStudio: true,
      }
    : {
        id: "api-key",
        title: "Connect your Groq API key 🔑",
        text: "PitchCraft uses Groq to generate your football content. Add your own Groq API key to enable AI generation.",
        hint: "Paste it in the API Configuration box. You can reopen it anytime with the ⚙ icon at the top.",
        targets: ["api-config"],
        toStudio: true,
        openApiConfig: true,
      },
  {
    id: "studio",
    title: "Studio ✨",
    text: "Create football posts, threads, hot takes, debates, match content and more.",
    targets: ["nav-studio"],
    toStudio: true,
  },
  {
    id: "categories",
    title: "Choose a content type ⚽",
    text: "Pick a category such as Transfer News, Match Review, Tactical Analysis, Hot Take, Player Comparison and more.",
    targets: ["categories"],
    toStudio: true,
  },
  {
    id: "prompt",
    title: "Enter your football idea 💡",
    text: "Use a built-in category or enter your own football idea as a prompt.",
    targets: ["prompt"],
    toStudio: true,
  },
  {
    id: "generate",
    title: "Generate 🚀",
    text: "Turn your football idea into ready-to-edit content.",
    targets: ["generate"],
    toStudio: true,
  },
  {
    id: "history",
    title: "History 🕘",
    text: "Find your previous generations here.",
    targets: ["history", "side-panel"],
    toStudio: true,
  },
  {
    id: "saved-prompts",
    title: "Saved Prompts 🔖",
    text: "Save useful prompts so you can reuse them later.",
    targets: ["saved-prompts"],
    toStudio: true,
  },
  {
    id: "finish",
    title: "You're ready! 🎉",
    text: "Start creating your next football post with PitchCraft.",
    targets: null,
    toStudio: true,
  },
];

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------
function isVisible(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  return el.getClientRects().length > 0 && r.width > 0 && r.height > 0;
}

function findVisible(targets) {
  if (!targets) return null;
  for (const name of targets) {
    const all = document.querySelectorAll(`[data-tour="${name}"]`);
    for (const el of all) if (isVisible(el)) return el;
  }
  return null;
}

function ensureInView(el) {
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const outOfBand = r.top < 72 || r.bottom > vh - 16;
  try {
    el.scrollIntoView({ block: outOfBand ? "center" : "nearest", behavior: "smooth" });
  } catch {
    // ignore
  }
}

function sameRect(a, b) {
  return a && b && a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

function clamp(n, lo, hi) {
  return Math.min(Math.max(n, lo), hi);
}

const PAD = 6;
const GAP = 14;
const MARGIN = 12;

function placeTooltip(rect, tw, th, vw, vh) {
  if (!rect) {
    return { side: null, left: Math.max(MARGIN, (vw - tw) / 2), top: Math.max(MARGIN, (vh - th) / 2) };
  }
  const r = { left: rect.left - PAD, top: rect.top - PAD, right: rect.left + rect.width + PAD, bottom: rect.top + rect.height + PAD };
  const cx = (r.left + r.right) / 2;
  const cy = (r.top + r.bottom) / 2;
  let side = null;
  if (vh - r.bottom >= th + GAP + MARGIN) side = "bottom";
  else if (r.top >= th + GAP + MARGIN) side = "top";
  else if (vw - r.right >= tw + GAP + MARGIN) side = "right";
  else if (r.left >= tw + GAP + MARGIN) side = "left";

  if (side === "bottom" || side === "top") {
    const left = clamp(cx - tw / 2, MARGIN, vw - tw - MARGIN);
    const top = side === "bottom" ? r.bottom + GAP : r.top - GAP - th;
    return { side, left, top, arrow: clamp(cx - left, 20, tw - 20) };
  }
  if (side === "right" || side === "left") {
    const top = clamp(cy - th / 2, MARGIN, vh - th - MARGIN);
    const left = side === "right" ? r.right + GAP : r.left - GAP - tw;
    return { side, left, top, arrow: clamp(cy - top, 20, th - 20) };
  }
  // Target too large to fit a tooltip beside it: dock to the bottom, no arrow.
  return { side: null, left: Math.max(MARGIN, (vw - tw) / 2), top: Math.max(MARGIN, vh - th - MARGIN) };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function OnboardingTour({ setActiveView, setShowApiConfig, onFinish }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [size, setSize] = useState({ w: 340, h: 190 });
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const tipRef = useRef(null);
  const targetRef = useRef(null);
  const actionsRef = useRef({ setActiveView, setShowApiConfig });
  actionsRef.current = { setActiveView, setShowApiConfig };

  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;
  const tw = Math.min(340, vp.w - MARGIN * 2);

  // Viewport size (responsive).
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Escape = skip. Doesn't steal focus or block the app.
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onFinish(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onFinish]);

  // Per step: make sure the right view/panel is showing, then track the target
  // element every frame (handles smooth scroll, panel animations, resizes).
  useEffect(() => {
    const { setActiveView: goView, setShowApiConfig: openCfg } = actionsRef.current;
    if (step.toStudio) goView("studio");
    if (step.openApiConfig) openCfg(true);

    targetRef.current = null;
    let scrolled = false;
    let raf;
    const tick = () => {
      let el = targetRef.current;
      if (!isVisible(el)) {
        el = findVisible(step.targets);
        targetRef.current = el;
        scrolled = false;
      }
      if (el) {
        if (!scrolled) { ensureInView(el); scrolled = true; }
        const b = el.getBoundingClientRect();
        const next = { left: b.left, top: b.top, width: b.width, height: b.height };
        setRect((prev) => (sameRect(prev, next) ? prev : next));
      } else {
        setRect((prev) => (prev === null ? prev : null));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Measure the tooltip so it can be placed without overflowing the screen.
  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el) return;
    const h = el.offsetHeight;
    setSize((s) => (s.h === h && s.w === tw ? s : { w: tw, h }));
  });

  const pos = placeTooltip(rect, tw, size.h, vp.w, vp.h);

  const arrowBase = {
    position: "absolute", width: 12, height: 12, background: CARD, transform: "rotate(45deg)",
  };
  const border = `1px solid ${CARD_BORDER}`;
  const arrowStyle =
    pos.side === "bottom" ? { ...arrowBase, top: -7, left: pos.arrow - 6, borderTop: border, borderLeft: border }
    : pos.side === "top" ? { ...arrowBase, bottom: -7, left: pos.arrow - 6, borderBottom: border, borderRight: border }
    : pos.side === "right" ? { ...arrowBase, left: -7, top: pos.arrow - 6, borderLeft: border, borderBottom: border }
    : pos.side === "left" ? { ...arrowBase, right: -7, top: pos.arrow - 6, borderTop: border, borderRight: border }
    : null;

  return (
    <>
      {/* Dim + spotlight. pointer-events:none so the app stays usable. */}
      {rect ? (
        <div
          aria-hidden="true"
          style={{
            position: "fixed", zIndex: 65, pointerEvents: "none", borderRadius: 18,
            left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2,
            boxShadow: `0 0 0 9999px rgba(0,0,0,0.55), 0 0 0 2px ${BLUE}`,
          }}
        />
      ) : (
        <div aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 65, pointerEvents: "none", background: "rgba(0,0,0,0.55)" }} />
      )}

      <motion.div
        key={step.id}
        ref={tipRef}
        role="dialog"
        aria-label="PitchCraft guided tour"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }}
        className="p-4 md:p-5"
        style={{
          ...glassCard, position: "fixed", zIndex: 70, width: tw, left: pos.left, top: pos.top,
          borderRadius: 16, boxShadow: "0 12px 40px -8px rgba(0,0,0,0.55)", color: TEXT,
        }}
      >
        {arrowStyle && <div aria-hidden="true" style={arrowStyle} />}
        <div className="text-sm font-semibold mb-1.5">{step.title}</div>
        <p className="text-[13px] leading-relaxed" style={{ color: SUBTEXT }}>{step.text}</p>
        {step.hint && <p className="text-xs leading-relaxed mt-2" style={{ color: SUBTEXT }}>{step.hint}</p>}

        <div className="flex items-center justify-between gap-3 mt-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-[11px] shrink-0" style={{ color: SUBTEXT }}>{index + 1} / {STEPS.length}</span>
            {!isLast && (
              <button onClick={onFinish} className="text-xs font-medium underline-offset-2 hover:underline" style={{ color: SUBTEXT }}>
                Skip tour
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {index > 0 && (
              <button
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-200"
                style={{ border: `1px solid ${CARD_BORDER}`, color: TEXT }}
                onMouseEnter={(e) => (e.currentTarget.style.background = OVERLAY_5)}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                Back
              </button>
            )}
            <button
              onClick={() => (isLast ? onFinish() : setIndex((i) => i + 1))}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white transition-transform hover:scale-[1.03] active:scale-[0.98]"
              style={gradBtn}
            >
              {isLast ? "Get Started" : "Next"}
            </button>
          </div>
        </div>
      </motion.div>
    </>
  );
}
