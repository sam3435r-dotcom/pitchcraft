// src/lib/voiceMemory.js
import { KNOWN_CLUBS } from "../features/studio/categories.js";

const STORAGE_PREFIX = "pc_voice_memory_v1_";

export const VOICE_PRESET_TAGS = [
  { id: "relatable", label: "Relatable Fan" },
  { id: "banter", label: "Banter & Memes" },
  { id: "punchy", label: "Short & Punchy" },
  { id: "tactical", label: "Tactical Sharp" },
  { id: "hottake", label: "Spicy Hot Takes" },
  { id: "insider", label: "Transfer Insider" },
];

function emptyProfile() {
  return {
    selectedTags: ["relatable", "punchy"],
    customInstructions: "",
    clubCounts: {},
    categoryCounts: {},
    recentTopics: [],
    likedExamples: [],
    editPairs: [],
    totalSignals: 0,
    updatedAt: null,
  };
}

function storageKey(userId) {
  return STORAGE_PREFIX + (userId || "guest");
}

export function loadVoiceMemory(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return emptyProfile();
    return { ...emptyProfile(), ...JSON.parse(raw) };
  } catch {
    return emptyProfile();
  }
}

export function saveVoiceMemory(userId, profile) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify({
      ...profile,
      updatedAt: new Date().toISOString(),
    }));
  } catch {
    // ignore storage errors
  }
}

export function resetVoiceMemory(userId) {
  const fresh = emptyProfile();
  saveVoiceMemory(userId, fresh);
  return fresh;
}

function detectClubs(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  return KNOWN_CLUBS.filter((club) => lower.includes(club.toLowerCase()));
}

export function recordPromptSignal(userId, { prompt, categoryId }) {
  const current = loadVoiceMemory(userId);
  const cleanPrompt = (prompt || "").trim();
  const nextClubs = { ...current.clubCounts };
  for (const club of detectClubs(cleanPrompt)) {
    nextClubs[club] = (nextClubs[club] || 0) + 1;
  }

  const nextCategories = { ...current.categoryCounts };
  if (categoryId) nextCategories[categoryId] = (nextCategories[categoryId] || 0) + 1;

  const nextTopics = cleanPrompt
    ? [cleanPrompt.slice(0, 120), ...current.recentTopics.filter((t) => t.toLowerCase() !== cleanPrompt.slice(0, 120).toLowerCase())].slice(0, 8)
    : current.recentTopics;

  const updated = {
    ...current,
    clubCounts: nextClubs,
    categoryCounts: nextCategories,
    recentTopics: nextTopics,
    totalSignals: current.totalSignals + 1,
    updatedAt: new Date().toISOString(),
  };
  saveVoiceMemory(userId, updated);
  return updated;
}

export function recordLikedExample(userId, text) {
  const clean = (text || "").trim();
  if (!clean) return loadVoiceMemory(userId);
  const current = loadVoiceMemory(userId);
  const nextClubs = { ...current.clubCounts };
  for (const club of detectClubs(clean)) {
    nextClubs[club] = (nextClubs[club] || 0) + 1;
  }
  const nextExamples = [clean.slice(0, 280), ...current.likedExamples.filter((e) => e !== clean.slice(0, 280))].slice(0, 6);
  const updated = {
    ...current,
    clubCounts: nextClubs,
    likedExamples: nextExamples,
    totalSignals: current.totalSignals + 1,
    updatedAt: new Date().toISOString(),
  };
  saveVoiceMemory(userId, updated);
  return updated;
}

export function recordEditSignal(userId, beforeText, afterText) {
  const before = (beforeText || "").trim();
  const after = (afterText || "").trim();
  if (!before || !after || before === after) return loadVoiceMemory(userId);
  if (Math.abs(before.length - after.length) < 4 && before.toLowerCase().slice(0, 20) === after.toLowerCase().slice(0, 20)) {
    return loadVoiceMemory(userId);
  }
  const current = loadVoiceMemory(userId);
  const pair = { before: before.slice(0, 220), after: after.slice(0, 220) };
  const deduped = current.editPairs.filter((p) => p.before !== pair.before);
  const updated = {
    ...current,
    editPairs: [pair, ...deduped].slice(0, 4),
    totalSignals: current.totalSignals + 1,
    updatedAt: new Date().toISOString(),
  };
  saveVoiceMemory(userId, updated);
  return updated;
}

export function getTopClubs(profile, limit = 4) {
  return Object.entries(profile?.clubCounts || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([club]) => club);
}

export function getEvolutionStage(profile) {
  const signals = profile?.totalSignals || 0;
  if (signals >= 15) return { label: "Dialed In", level: 4 };
  if (signals >= 8) return { label: "Adapting Fast", level: 3 };
  if (signals >= 3) return { label: "Learning Your Voice", level: 2 };
  return { label: "Starter Voice", level: 1 };
}

export function formatVoiceContextForPrompt(profile) {
  if (!profile) return "";
  const lines = [];

  const activeTags = (profile.selectedTags || [])
    .map((id) => VOICE_PRESET_TAGS.find((t) => t.id === id)?.label)
    .filter(Boolean);
  if (activeTags.length) lines.push(`Preferred vibe tags: ${activeTags.join(", ")}.`);

  if (profile.customInstructions && profile.customInstructions.trim()) {
    lines.push(`Creator's explicit voice notes: "${profile.customInstructions.trim()}"`);
  }

  const topClubs = getTopClubs(profile, 4);
  if (topClubs.length) lines.push(`Clubs this creator talks about most: ${topClubs.join(", ")}.`);

  if (profile.recentTopics && profile.recentTopics.length) {
    lines.push(`Recent topics the user cared about: ${profile.recentTopics.slice(0, 4).map((t) => `"${t}"`).join(" | ")}`);
  }

  if (profile.likedExamples && profile.likedExamples.length) {
    lines.push("Examples of posts this creator liked/saved (match this energy & rhythm, do NOT copy them):");
    profile.likedExamples.slice(0, 4).forEach((ex, i) => lines.push(`  ${i + 1}. "${ex}"`));
  }

  if (profile.editPairs && profile.editPairs.length) {
    lines.push("How this creator tends to edit drafts (learn their phrasing & brevity preferences):");
    profile.editPairs.slice(0, 3).forEach((p, i) => {
      lines.push(`  ${i + 1}. Draft: "${p.before}" -> Preferred edit: "${p.after}"`);
    });
  }

  if (lines.length === 0) return "";
  return `EVOLVING USER VOICE PROFILE (adapt naturally to this creator):\n${lines.join("\n")}`;
}