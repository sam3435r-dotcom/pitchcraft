// src/core/guestMode.js
//
// Manages the 2 free try-before-signup guest generations and preserves guest
// drafts, favorites, and saved prompts in localStorage so they survive refresh
// and carry straight into the user's account once they sign up.

export const GUEST_TRIAL_LIMIT = 2;

const TRIALS_KEY = "pc_guest_trials_used";
const HISTORY_KEY = "pc_guest_history";
const FAVORITES_KEY = "pc_guest_favorites";
const PROMPTS_KEY = "pc_guest_saved_prompts";
const GUEST_TOUR_KEY = "pc_guest_tour_done";

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function readGuestTrialsUsed() {
  const n = Number(safeRead(TRIALS_KEY, 0));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function writeGuestTrialsUsed(count) {
  safeWrite(TRIALS_KEY, Math.max(0, Number(count) || 0));
}

export function readGuestHistory() {
  const arr = safeRead(HISTORY_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export function writeGuestHistory(items) {
  safeWrite(HISTORY_KEY, Array.isArray(items) ? items.slice(0, 10) : []);
}

export function readGuestFavorites() {
  const arr = safeRead(FAVORITES_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export function writeGuestFavorites(items) {
  safeWrite(FAVORITES_KEY, Array.isArray(items) ? items.slice(0, 20) : []);
}

export function readGuestSavedPrompts() {
  const arr = safeRead(PROMPTS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export function writeGuestSavedPrompts(items) {
  safeWrite(PROMPTS_KEY, Array.isArray(items) ? items.slice(0, 20) : []);
}

export function clearGuestDrafts() {
  try {
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(FAVORITES_KEY);
    localStorage.removeItem(PROMPTS_KEY);
  } catch {
    // ignore
  }
}

export function hasGuestCompletedTour() {
  try {
    return localStorage.getItem(GUEST_TOUR_KEY) === "1";
  } catch {
    return true;
  }
}

export function markGuestTourCompleted() {
  try {
    localStorage.setItem(GUEST_TOUR_KEY, "1");
  } catch {
    // ignore
  }
}