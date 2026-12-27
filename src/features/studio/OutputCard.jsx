// src/features/studio/OutputCard.jsx
import { motion } from "framer-motion";
import React, { useState, useRef, useEffect } from "react";
import {
  Pencil, Check, Copy, RefreshCw, Bookmark, Heart
} from "lucide-react";
import { glassCard, BLUE, GREEN, TEXT, SUBTEXT, CARD_BORDER, OVERLAY_6 } from "../../theme/tokens.js";
import { EditableText } from "../../components/EditableText.jsx";
import { IconButton } from "../../components/IconButton.jsx";

const X_CHAR_LIMIT = 280;

function XIcon({ size = 13 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export const OutputCard = React.memo(function OutputCard({
  post, index, onChange, onSave, onFavorite, onRegenerate,
  saved, favorited, regenerating, anyRegenerating, onCopied, isDemo = false,
}) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => () => clearTimeout(copyTimerRef.current), []);

  const handleCopy = () => {
    navigator.clipboard?.writeText(post.text).catch(() => {});
    setCopied(true);
    onCopied && onCopied();
    clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
  };

  const charCount = (post.text || "").length;
  const overLimit = charCount > X_CHAR_LIMIT;
  const nearLimit = charCount >= 250 && !overLimit;
  const charColor = overLimit ? "#F87171" : nearLimit ? "#FBBF24" : SUBTEXT;
  const postToXUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(post.text || "")}`;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ duration: 0.35, delay: index * 0.06, ease: "easeOut" }}
      whileHover={{ y: -3 }}
      className="rounded-[20px] p-5 relative overflow-hidden group"
      style={glassCard}
    >
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{ background: "radial-gradient(500px circle at 0% 0%, rgba(30,158,90,0.08), transparent 60%)" }}
      />
      <div className="flex items-start gap-3 relative">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-bold text-xs"
          style={{ backgroundImage: `linear-gradient(135deg, ${BLUE}, ${GREEN})`, color: "#0F1115" }}
        >
          FC
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
            <span className="font-semibold text-sm" style={{ color: TEXT }}>Pitchcraft</span>
            <span className="text-xs" style={{ color: SUBTEXT }}>@pitchside_ai · now</span>
            {isDemo && (
              <span
                className="text-[10px] px-1.5 py-0.5 rounded-full ml-1 font-medium"
                style={{ background: "rgba(212,167,44,0.14)", color: GREEN }}
              >
                demo
              </span>
            )}
            {post.edited && (
              <span
                className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full ml-1"
                style={{ background: "rgba(30,158,90,0.12)", color: BLUE }}
              >
                <Pencil size={9} /> edited
              </span>
            )}
          </div>
          <div style={{ opacity: regenerating ? 0.4 : 1, transition: "opacity 0.2s" }}>
            <EditableText value={post.text} onChange={(v) => onChange(index, v)} />
          </div>
        </div>
      </div>
      <div
        className="flex items-center justify-between mt-4 pt-3 relative flex-wrap gap-2"
        style={{ borderTop: `1px solid ${CARD_BORDER}` }}
      >
        <div className="flex items-center gap-1 flex-wrap">
          <IconButton icon={copied ? Check : Copy} label={copied ? "Copied" : "Copy"} onClick={handleCopy} active={copied} />
          <IconButton
            icon={() => (
              <motion.span
                animate={regenerating ? { rotate: 360 } : {}}
                transition={regenerating ? { duration: 0.8, repeat: Infinity, ease: "linear" } : {}}
                style={{ display: "flex" }}
              >
                <RefreshCw size={14} />
              </motion.span>
            )}
            label={regenerating ? "Regenerating…" : "Regenerate"}
            onClick={() => onRegenerate(index)}
            active={regenerating}
            disabled={anyRegenerating && !regenerating}
          />
          <IconButton icon={Bookmark} label="Save" onClick={() => onSave(index)} active={saved} />
          <IconButton
            icon={() => (
              <motion.span
                key={favorited ? "on" : "off"}
                initial={favorited ? { scale: 0.5 } : false}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 14 }}
                style={{ display: "flex" }}
              >
                <Heart size={14} fill={favorited ? "currentColor" : "none"} />
              </motion.span>
            )}
            label="Favourite"
            onClick={() => onFavorite(index)}
            active={favorited}
          />
        </div>
        <div className="flex items-center gap-2">
          <span
            className="text-[11px] font-medium tabular-nums"
            style={{ color: charColor }}
            title={overLimit ? "Over X's 280-character standard limit" : "Characters / X standard limit"}
          >
            {charCount}/{X_CHAR_LIMIT}
          </span>
          <a
            href={postToXUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Post directly to X"
            aria-label="Post to X"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200"
            style={{ color: TEXT, background: OVERLAY_6, border: `1px solid ${CARD_BORDER}` }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(30,158,90,0.16)"; e.currentTarget.style.borderColor = "rgba(30,158,90,0.4)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = OVERLAY_6; e.currentTarget.style.borderColor = CARD_BORDER; }}
          >
            <XIcon size={12} />
            <span>Post to X</span>
          </a>
        </div>
      </div>
    </motion.div>
  );
});
