// Theme tokens. Values are CSS custom properties (see src/index.css for the
// dark/light definitions), so every component using these constants
// switches automatically when the app's data-theme attribute changes —
// no per-component light/dark logic needed for these core colors.

export const BG = "var(--bg)";

export const BG_SOFT = "var(--bg-soft)";

export const CARD = "var(--card)";

export const CARD_BORDER = "var(--card-border)";

export const BLUE = "var(--blue)";

export const GREEN = "var(--green)";

export const TEXT = "var(--text)";

export const SUBTEXT = "var(--subtext)";

// Subtle surface overlays (hover states, faint fills, thin borders) — see
// src/index.css for the theme-aware definitions of each rung.
export const OVERLAY_2 = "var(--overlay-2)";
export const OVERLAY_3 = "var(--overlay-3)";
export const OVERLAY_4 = "var(--overlay-4)";
export const OVERLAY_5 = "var(--overlay-5)";
export const OVERLAY_6 = "var(--overlay-6)";
export const OVERLAY_7 = "var(--overlay-7)";
export const OVERLAY_8 = "var(--overlay-8)";
export const OVERLAY_10 = "var(--overlay-10)";

export const BG_TRANSLUCENT = "var(--bg-translucent)";

export const gradText = {
  backgroundImage: `linear-gradient(90deg, ${BLUE}, ${GREEN})`,
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
  backgroundClip: "text",
};

export const gradBtn = {
  backgroundImage: `linear-gradient(135deg, ${BLUE} 0%, #146B3D 60%, ${GREEN} 130%)`,
  boxShadow: `0 4px 14px -4px rgba(0,0,0,0.45)`,
};

export const glassCard = {
  background: CARD,
  border: `1px solid ${CARD_BORDER}`,
  boxShadow: "0 1px 2px rgba(0,0,0,0.3)",
};
