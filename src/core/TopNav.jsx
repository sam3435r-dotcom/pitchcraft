// src/core/TopNav.jsx
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard, Sparkles, CreditCard, Settings, Crown, User, LogOut, Sun, Moon, HelpCircle
} from "lucide-react";
import { useEscapeKey } from "../lib/hooks.js";
import { BLUE, GREEN, CARD_BORDER, gradBtn, gradText, SUBTEXT, glassCard, TEXT, OVERLAY_3, BG_TRANSLUCENT } from "../theme/tokens.js";

export const NAV_TABS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "studio", label: "Studio", icon: Sparkles },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "settings", label: "Settings", icon: Settings },
];

export function TopNav({
  activeView, setActiveView, engineMode, isGenerating, apiKeyPresent, providerLabel = "Groq",
  onOpenApiConfig, user, isGuest = false, guestTrialsLeft = 0, onOpenAuth, isPro, onLogout,
  theme, onToggleTheme, onStartTour,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEscapeKey(menuOpen, () => setMenuOpen(false));
  const initials = user
    ? (user.fullName || user.email || "U").split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase()
    : "";

  const badge = isGenerating
    ? { label: "Generating…", color: BLUE }
    : isGuest
      ? guestTrialsLeft > 0
        ? { label: `${guestTrialsLeft} free ${guestTrialsLeft === 1 ? "try" : "tries"} left`, color: BLUE }
        : { label: "Sign up to keep drafts", color: "#FBBF24" }
      : engineMode === "live" ? { label: `Live ${providerLabel} Engine`, color: GREEN }
      : engineMode === "error" ? { label: `${providerLabel} Error`, color: "#F87171" }
      : engineMode === "simulated" ? { label: "Offline Draft", color: "#FBBF24" }
      : apiKeyPresent ? { label: `${providerLabel} Ready`, color: GREEN }
      : { label: "API Key Required", color: "#FBBF24" };

  return (
    <header className="sticky top-0 z-30" style={{ background: BG_TRANSLUCENT, backdropFilter: "blur(14px)", borderBottom: `1px solid ${CARD_BORDER}` }}>
      <div className="max-w-[1400px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={gradBtn}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <line x1="12" y1="5" x2="12" y2="19" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <span className="font-bold tracking-tight text-[15px] hidden sm:inline">Pitch<span style={gradText}>craft</span></span>
          {isPro && (
            <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ background: "rgba(30,158,90,0.12)", color: BLUE }}>
              <Crown size={10} /> PRO
            </span>
          )}
        </div>

        <nav className="hidden md:flex items-center gap-1 rounded-xl p-1" style={{ background: OVERLAY_3 }}>
          {NAV_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeView === t.id;
            return (
              <button
                key={t.id} onClick={() => setActiveView(t.id)} data-tour={t.id === "studio" ? "nav-studio" : undefined}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-200"
                style={{ background: active ? "rgba(30,158,90,0.15)" : "transparent", color: active ? BLUE : SUBTEXT }}
              >
                <Icon size={13} /> {t.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="hidden lg:flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full"
            style={{ background: `${badge.color}1A`, color: badge.color, border: `1px solid ${badge.color}40` }}
          >
            <motion.span className="w-1.5 h-1.5 rounded-full" style={{ background: badge.color }} animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} />
            {badge.label}
          </span>
          <button
            className="p-2 rounded-lg"
            style={{ color: SUBTEXT }}
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {onStartTour && (
            <button className="p-2 rounded-lg" style={{ color: SUBTEXT }} onClick={onStartTour} title="Take Tour" aria-label="Take Tour"><HelpCircle size={18} /></button>
          )}
          <button className="p-2 rounded-lg" style={{ color: SUBTEXT }} onClick={onOpenApiConfig} title="API Configuration"><Settings size={18} /></button>

          {isGuest ? (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onOpenAuth && onOpenAuth("login", "manual")}
                className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                style={{ color: TEXT, border: `1px solid ${CARD_BORDER}` }}
              >
                Log in
              </button>
              <button
                onClick={() => onOpenAuth && onOpenAuth("signup", "manual")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-transform hover:scale-[1.03] active:scale-[0.98]"
                style={gradBtn}
              >
                Sign Up
              </button>
            </div>
          ) : (
            <div className="relative">
              <button onClick={() => setMenuOpen((v) => !v)} className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs" style={{ backgroundImage: `linear-gradient(135deg, ${BLUE}, ${GREEN})`, color: "#0F1115" }}>
                {initials}
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      className="absolute right-0 mt-2 w-56 rounded-xl p-2 z-40" style={glassCard}
                    >
                      <div className="px-3 py-2 mb-1" style={{ borderBottom: `1px solid ${CARD_BORDER}` }}>
                        <div className="text-sm font-semibold truncate">{user.fullName}</div>
                        <div className="text-xs truncate" style={{ color: SUBTEXT }}>{user.email}</div>
                      </div>
                      <button onClick={() => { setActiveView("settings"); setMenuOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left" style={{ color: TEXT }}>
                        <User size={14} /> Profile &amp; Settings
                      </button>
                      <button onClick={() => { setActiveView("billing"); setMenuOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left" style={{ color: TEXT }}>
                        <CreditCard size={14} /> Billing
                      </button>
                      <button onClick={onLogout} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left" style={{ color: "#F87171" }}>
                        <LogOut size={14} /> Log out
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
      <div className="md:hidden flex items-center gap-1 px-3 pb-2 overflow-x-auto">
        {NAV_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeView === t.id;
          return (
            <button key={t.id} onClick={() => setActiveView(t.id)} data-tour={t.id === "studio" ? "nav-studio" : undefined} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shrink-0" style={{ background: active ? "rgba(30,158,90,0.15)" : "transparent", color: active ? BLUE : SUBTEXT }}>
              <Icon size={13} /> {t.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
