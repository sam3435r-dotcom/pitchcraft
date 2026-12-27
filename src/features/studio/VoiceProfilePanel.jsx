// src/features/studio/VoiceProfilePanel.jsx
//
// Flip `COMING_SOON` to `false` when you're ready to unlock this feature.
// Change `FEATURE_NAME` to whatever name you prefer.

import { AnimatePresence, motion } from "framer-motion";
import { Brain, ChevronDown, ChevronUp, Lock, RotateCcw } from "lucide-react";
import { VOICE_PRESET_TAGS, getTopClubs, getEvolutionStage } from "../../lib/voiceMemory.js";
import { glassCard, BLUE, GREEN, SUBTEXT, CARD_BORDER, TEXT, OVERLAY_3 } from "../../theme/tokens.js";

const FEATURE_NAME = "Touchline DNA";
const COMING_SOON = true;

export function VoiceProfilePanel({ profile, onToggleTag, onChangeNotes, onReset, open, onToggle }) {
  const stage = getEvolutionStage(profile);
  const topClubs = getTopClubs(profile, 4);
  const likesCount = profile?.likedExamples?.length || 0;
  const editsCount = profile?.editPairs?.length || 0;
  const signals = profile?.totalSignals || 0;

  return (
    <section className="rounded-[20px] mb-8 overflow-hidden" style={glassCard}>
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-5 py-4 md:px-6 transition-colors duration-200"
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: COMING_SOON ? "rgba(212,167,44,0.12)" : "rgba(30,158,90,0.12)" }}
          >
            {COMING_SOON
              ? <Lock size={15} style={{ color: GREEN }} />
              : <Brain size={15} style={{ color: BLUE }} />}
          </div>
          <div className="text-left">
            <div className="text-sm font-semibold flex items-center gap-2 flex-wrap">
              {FEATURE_NAME}
              <span
                className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  background: COMING_SOON ? "rgba(212,167,44,0.14)" : "rgba(30,158,90,0.12)",
                  color: COMING_SOON ? GREEN : BLUE,
                }}
              >
                {COMING_SOON ? "Advanced · Coming Soon" : stage.label}
              </span>
            </div>
            <div className="text-xs" style={{ color: SUBTEXT }}>
              {COMING_SOON
                ? "Custom AI voice memory that learns your football style — launching soon"
                : signals === 0
                  ? "Adapts to your football voice as you generate, favorite, and edit tweets"
                  : `Learned from ${signals} interaction${signals === 1 ? "" : "s"}${topClubs.length ? ` · Focus: ${topClubs.slice(0, 2).join(", ")}` : ""}`}
            </div>
          </div>
        </div>
        {open ? <ChevronUp size={16} style={{ color: SUBTEXT }} /> : <ChevronDown size={16} style={{ color: SUBTEXT }} />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="px-5 md:px-6 pb-6 pt-4 space-y-4" style={{ borderTop: `1px solid ${CARD_BORDER}` }}>
              {COMING_SOON ? (
                <div
                  className="rounded-xl p-4 flex items-start gap-3"
                  style={{ background: OVERLAY_3, border: `1px solid ${CARD_BORDER}` }}
                >
                  <Lock size={16} className="shrink-0 mt-0.5" style={{ color: GREEN }} />
                  <div className="text-xs leading-relaxed" style={{ color: SUBTEXT }}>
                    <div className="font-semibold mb-1" style={{ color: TEXT }}>
                      {FEATURE_NAME} is an upcoming advanced feature
                    </div>
                    <p>
                      Soon, Pitchcraft will learn your favorite clubs, humor, phrasing edits, and saved bangers so
                      every generated post sounds unmistakably like your account. It&apos;s on hold for now while we
                      polish the core Studio.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-xs font-medium mb-2 block" style={{ color: SUBTEXT }}>
                      Football Twitter Vibe
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {VOICE_PRESET_TAGS.map((tag) => {
                        const active = (profile?.selectedTags || []).includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() => onToggleTag(tag.id)}
                            className="px-3 py-1.5 rounded-xl text-xs font-medium transition-all duration-150"
                            style={{
                              background: active ? "rgba(30,158,90,0.15)" : OVERLAY_3,
                              color: active ? BLUE : SUBTEXT,
                              border: `1px solid ${active ? "rgba(30,158,90,0.4)" : CARD_BORDER}`,
                            }}
                          >
                            {tag.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium mb-1.5 block" style={{ color: SUBTEXT }}>
                      Personal Voice &amp; Club Notes
                    </label>
                    <textarea
                      value={profile?.customInstructions || ""}
                      onChange={(e) => onChangeNotes(e.target.value)}
                      rows={2}
                      placeholder="e.g. Arsenal fan, dry banter, short sentences, no cringy hashtags or corporate tone."
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm outline-none resize-none placeholder:opacity-50"
                      style={{ background: OVERLAY_3, border: `1px solid ${CARD_BORDER}`, color: TEXT }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 flex-wrap pt-2" style={{ borderTop: `1px solid ${CARD_BORDER}` }}>
                    <div className="text-xs flex items-center gap-3 flex-wrap" style={{ color: SUBTEXT }}>
                      <span>Favorites learned: <strong style={{ color: TEXT }}>{likesCount}</strong></span>
                      <span>Edits learned: <strong style={{ color: TEXT }}>{editsCount}</strong></span>
                      {topClubs.length > 0 && (
                        <span>Clubs: <strong style={{ color: GREEN }}>{topClubs.join(", ")}</strong></span>
                      )}
                    </div>
                    {signals > 0 && (
                      <button
                        type="button"
                        onClick={onReset}
                        className="text-xs font-medium flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors"
                        style={{ color: SUBTEXT, border: `1px solid ${CARD_BORDER}` }}
                      >
                        <RotateCcw size={12} /> Reset Memory
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}