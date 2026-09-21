// src/services/aiService.js
//
// Central AI service layer. Every call to Groq (or fallback to local mock
// content) goes through this file — nothing else in the app talks to Groq
// directly. This keeps the API key handling, error handling, and prompt
// design in one place.

/* ------------------------------------------------------------------ */
/*  CONFIGURATION — change this one line to switch models             */
/* ------------------------------------------------------------------ */
export const GROQ_MODEL = "openai/gpt-oss-20b"; // fast, production-ready default

// Shown in the app's model picker. Groq deprecated llama-3.1-8b-instant and
// llama-3.3-70b-versatile on 2026-06-17 — these are their recommended,
// currently-supported replacements.
export const GROQ_MODEL_OPTIONS = [
  { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B (fastest)" },
  { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (higher quality)" },
  { id: "qwen/qwen3.6-27b", label: "Qwen 3.6 27B (alternative)" },
];

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 15000;

/** Resolves the Groq API key. Priority: an explicit key passed in by the
 *  caller (e.g. one pasted into the app's API Configuration panel), then the
 *  VITE_GROQ_API_KEY environment variable. Never hardcoded anywhere. */
function resolveApiKey(explicitKey) {
  if (explicitKey && explicitKey.trim()) return explicitKey.trim();
  const envKey = typeof import.meta !== "undefined" ? import.meta.env?.VITE_GROQ_API_KEY : undefined;
  return envKey && envKey.trim() ? envKey.trim() : null;
}

/* ------------------------------------------------------------------ */
/*  PROMPT DESIGN                                                      */
/* ------------------------------------------------------------------ */
const VOICE_SYSTEM_PROMPT = `You are the lead writer for an elite Football (soccer) Twitter/X account with millions of followers.
You write exactly like modern Football Twitter: short, punchy, opinionated, human, and engaging. Use CAPS sparingly for real emphasis, not every word. Use at most one or two emojis where they land naturally, never spam them. Never sound robotic, never sound like a press release, never over-explain. Vary sentence length and rhythm across posts so no two feel copy-pasted from a template. You only respond with strict JSON and nothing else — no markdown fences, no preamble, no commentary.`;

function buildUserPrompt(categoryLabel, subject, count, avoid, newsContext) {
  const avoidBlock = avoid && avoid.length
    ? `\nDo not repeat or closely rephrase any of these already-used posts:\n${avoid.map((a) => `- ${a}`).join("\n")}`
    : "";
  const newsBlock = newsContext ? `\n\n${newsContext}` : "";
  return `Content category: ${categoryLabel}
Topic / input: "${subject}"${newsBlock}

Write ${count} distinct ${categoryLabel} posts about this topic, in authentic modern Football Twitter voice.${avoidBlock}

Respond ONLY with JSON in exactly this shape, no other text:
{"posts": ["post 1", "post 2", "..."]}`;
}

/* ------------------------------------------------------------------ */
/*  SIMULATED FALLBACK ENGINE — used whenever no key exists or the     */
/*  live call fails for any reason, so generation never breaks.        */
/* ------------------------------------------------------------------ */
const FRAGMENTS = {
  breaking: {
    openers: (s) => [
      `🚨 BREAKING: ${s}.`, `🚨 This just landed — ${s}.`, `🔴 CONFIRMED: ${s}.`,
      `Woke up to this: ${s}.`, `Not a drill: ${s}.`, `Football just broke the internet: ${s}.`,
      `Source close to the club says ${s}.`, `${s}. Repeat: ${s}.`,
    ],
    closers: [
      "Football Twitter is NOT ready.", "My timeline is on fire right now 🔥", "Screenshot this moment.",
      "Where were you when you heard?", "This changes everything.", "Absolutely seismic.",
      "Nobody saw this coming.", "Let that sink in.",
    ],
  },
  transfer: {
    openers: (s) => [
      `🔴⚪ HERE WE GO? ${s}.`, `${s} — and the transfer market just shifted.`, `Medical booked. ${s}.`,
      `Shirt number leaked before the ink is dry: ${s}.`, `${s}. Rival fanbases are typing right now.`,
      `Add this to the window: ${s}.`, `Agent confirms talks are advancing — ${s}.`, `${s}. Here we go (maybe).`,
    ],
    closers: [
      "If this is real, nothing else matters this week.", "You know the drill by now.",
      "Deal or no deal, the discourse already won.", "Fee, wages, release clause — details incoming.",
      "Buckle up for the next 48 hours.", "This is the domino that moves five other deals.",
      "The unveiling photo alone is going to break the internet.",
    ],
  },
  preview: {
    openers: (s) => [
      `Preview time: ${s}.`, `${s} — the fixture nobody's sleeping on.`,
      `Form says one thing, history says another about ${s}.`, `${s}. This has "one moment of magic" written all over it.`,
      `Underrated angle heading into ${s}:`, `${s} — circle this one on the calendar.`,
    ],
    closers: [
      "Kickoff can't come soon enough.", "Whoever wins the first 15 minutes wins the game.",
      "The kind of fixture that makes you cancel plans.", "Set pieces might be the difference here.",
      "Bench depth could decide this one.", "This is why we love this sport.",
    ],
  },
  review: {
    openers: (s) => [
      `Full time thoughts on ${s}:`, `${s} in one word: chaos. In two: beautiful chaos.`,
      `That performance in ${s} deserves its own documentary.`, `${s} — the stats will say it was close. It didn't feel close.`,
      `Post-match verdict on ${s}:`,
    ],
    closers: [
      "Man of the match debates already kicking off.", "Some players earned their win bonus. Some owe an apology.",
      "Wild from start to finish.", "That's a result the table doesn't fully explain.",
      "Onto the next one — no time to sit in this.",
    ],
  },
  tactical: {
    openers: (s) => [
      `Tactical breakdown: ${s}.`, `The real story in ${s} isn't the scoreline.`,
      `${s} came down to one tweak in the press.`, `Everyone's watching the ball in ${s}. Smart fans are watching the fullbacks.`,
      `${s} was decided by structure, not stars.`,
    ],
    closers: [
      "Small change, massive impact.", "Football is a chess match with sprinting.",
      "This is why the manager gets paid the big money.", "Half-space overloads won the midfield battle.",
      "The shape switch at halftime was everything.",
    ],
  },
  compare: {
    openers: (s) => [
      `${s} — same sport, completely different superpowers.`, `If you built the perfect player from ${s}, who's donating what?`,
      `${s}: one wins you games alone, the other wins you titles with a team.`,
      `Numbers don't lie about ${s}, but numbers don't tell the whole story either.`, `${s} is the debate that refuses to die.`,
    ],
    closers: [
      "Comparing them is honestly the fun part.", "Both matter. Both are elite. Football is lucky to have them.",
      "This debate says more about us than about them.", "Different tools, same toolbox: elite.",
    ],
  },
  hottake: {
    openers: (s) => [
      `Hot take: ${s}.`, `${s} — said it with my whole chest.`, `Controversial but true: ${s}.`,
      `Nobody wants to hear this, but ${s}.`, `${s}. Not a take. A fact.`,
    ],
    closers: [
      "Come to the replies.", "This is not a hill I'm dying on, this is a mountain I'm building a house on.",
      "Say it with me.", "I'll wait for the quote tweets.",
    ],
  },
  debate: {
    openers: (s) => [
      `Unpopular opinion: ${s} isn't even the biggest debate we should be having.`, `${s} — pick a side, there's no neutral ground.`,
      `Genuinely can't believe this needs debating in 2026: ${s}.`, `${s}.`, `The discourse around ${s} says everything about football fans.`,
    ],
    closers: [
      "Change my mind.", "I'll wait.", "This is the argument that never actually ends.", "Every generation has this exact fight.",
    ],
  },
  predict: {
    openers: (s) => [
      `Prediction: ${s}.`, `Calling it now — ${s}.`, `${s}. My gut has been wrong before but not this time.`,
      `If ${s} doesn't happen I'm deleting the app. (I'm not. But still.)`,
    ],
    closers: ["Screenshot this.", "Remember who told you first.", "The data agrees with my gut for once.", "Book it."],
  },
  poll: {
    openers: (s) => [
      `Quick poll: ${s}`, `Settle this for me: ${s}`, `${s} — vote below, no in-betweens.`, `Poll of the day: ${s}`,
    ],
    closers: [
      "👍 Yes\n👎 No — reply and let's argue in the comments.", "🔵 Option A\n🟢 Option B — no in-betweens allowed.",
      "A) Absolutely\nB) Never in a million years.", "RT to vote yes, ❤️ to vote no.", "Be honest, not loyal.",
    ],
  },
  ragebait: {
    openers: (s) => [
      `${s}. Overrated. There, I said it.`, `If you actually believe ${s}, we cannot be friends.`,
      `${s} — before anyone comes for me, yes I've thought about it.`, `Rank ${s} as top 5 all time and I will personally mute you.`,
      `${s} is the most overhyped topic in football right now.`,
    ],
    closers: ["Waiting for the L's in my mentions.", "Sorry not sorry.", "No I'm not wrong.", "Fight me in the replies."],
  },
  funny: {
    openers: (s) => [
      `${s} 😭 football really said "watch this"`, `Me explaining ${s} to my girlfriend/boyfriend for the 15th time this week 💀`,
      `${s} — the VAR room right now is basically a group chat losing its mind`, `Not ${s} living rent free in my head since this morning 😂`,
      `${s}. Football Twitter's collective blood pressure just spiked.`,
    ],
    closers: ["This sport is not okay.", "Someone check on the fans.", "Send tweet.", "I can't with this league."],
  },
  thread: {
    openers: (s) => [
      `🧵 Let's talk about ${s}. A thread.`, `${s} — everyone's missing the real story here. Thread incoming 👇`,
      `I need to break down ${s} properly because the takes online are wild. 🧵`, `Quick thread on ${s} and why it matters more than people think:`,
      `${s}. Buckle up, this thread might get long. 🧵👇`,
    ],
    closers: ["(1/7) — more below.", "Let's get into it.", "Stick with me on this one.", "This is longer than usual but worth it."],
  },
  quote: {
    openers: (s) => [
      `This 👇 "${s}"`, `"${s}" — hard agree, quote tweeting before my mentions fill up.`,
      `Reading "${s}" again and yeah, still true.`, `"${s}" — someone had to say it.`,
    ],
    closers: ["Couldn't have said it better myself.", "Adding my two cents below.", "The most underrated take of the week honestly."],
  },
  engage: {
    openers: (s) => [
      `Genuine question: ${s}?`, `${s} — curious what the timeline actually thinks.`, `Let's hear it: ${s}?`,
      `${s}? Reply with your take, I'm reading every one today.`,
    ],
    closers: ["Drop your answer below 👇", "No wrong answers (except the obviously wrong ones).", "Big debate, simple question.", "Be honest."],
  },
};

// Self-contained category metadata (kept separate from the UI's icon-bearing
// category list on purpose — this file has no JSX/UI dependencies).
const CATEGORY_META = {
  breaking: "Breaking News", transfer: "Transfer News", preview: "Match Preview", review: "Match Review",
  tactical: "Tactical Analysis", debate: "Football Debate", compare: "Player Comparison", hottake: "Hot Take",
  predict: "Match Predictions", poll: "Poll Generator", ragebait: "Ragebait Generator", funny: "Funny Tweets",
  thread: "Thread Generator", quote: "Quote Tweet", engage: "Engagement Questions",
  // bonus-tool aliases
  hook: "Hot Take", headline: "Breaking News", threadb: "Thread Generator", matchday: "Match Preview",
  announce: "Transfer News", breakingb: "Breaking News", meme: "Funny Tweets",
};
const BONUS_ALIAS = { hook: "hottake", headline: "breaking", threadb: "thread", matchday: "preview", announce: "transfer", breakingb: "breaking", meme: "funny" };

function resolveFragmentKey(categoryId) {
  const key = BONUS_ALIAS[categoryId] || categoryId;
  return FRAGMENTS[key] ? key : "breaking";
}

function pickN(arr, n) {
  const pool = [...arr];
  const chosen = [];
  while (chosen.length < n && pool.length) {
    const idx = Math.floor(Math.random() * pool.length);
    chosen.push(pool.splice(idx, 1)[0]);
  }
  while (chosen.length < n) chosen.push(arr[Math.floor(Math.random() * arr.length)]);
  return chosen;
}

function mockGenerate(categoryId, subject, count) {
  const key = resolveFragmentKey(categoryId);
  const bank = FRAGMENTS[key];
  const openerPicks = pickN(bank.openers(subject), count);
  const closerPicks = pickN(bank.closers, count);
  const glue = key === "poll" || key === "thread" ? "\n" : " ";
  return openerPicks.map((op, i) => `${op}${glue}${closerPicks[i]}`);
}

/* ------------------------------------------------------------------ */
/*  ERROR MAPPING                                                      */
/* ------------------------------------------------------------------ */
function friendlyAiError(code) {
  switch (code) {
    case "INVALID_KEY": return "Groq rejected that API key. Check API Configuration.";
    case "RATE_LIMITED": return "Groq's rate limit was hit. Showing sample content for now.";
    case "TIMEOUT": return "Groq took too long to respond. Showing sample content for now.";
    case "NETWORK_ERROR": return "Couldn't reach Groq. Showing sample content for now.";
    case "PARSE_ERROR": return "Groq returned an unexpected format. Showing sample content for now.";
    case "API_ERROR": return "Groq returned an error. Showing sample content for now.";
    default: return "Something went wrong talking to Groq. Showing sample content for now.";
  }
}

/* ------------------------------------------------------------------ */
/*  LIVE GROQ CALL                                                     */
/* ------------------------------------------------------------------ */
async function callGroq({ categoryLabel, subject, count, avoid, apiKey, model, newsContext }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: model || GROQ_MODEL,
        temperature: 0.9,
        max_tokens: 1000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: VOICE_SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(categoryLabel, subject, count, avoid, newsContext) },
        ],
      }),
    });
  } catch (err) {
    if (err.name === "AbortError") throw Object.assign(new Error("Request timed out"), { code: "TIMEOUT" });
    throw Object.assign(new Error("Network error"), { code: "NETWORK_ERROR" });
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    // Groq's actual error body explains exactly what went wrong (bad
    // request, model issue, content policy, etc.) — log it so it's
    // visible in the browser console instead of being silently discarded
    // behind the generic "Groq returned an error" message the UI shows.
    const bodyText = await response.text().catch(() => "");
    console.error(`[Pitchcraft] Groq API error ${response.status} ${response.statusText}:`, bodyText);
    if (response.status === 401) throw Object.assign(new Error("Invalid API key"), { code: "INVALID_KEY" });
    if (response.status === 429) throw Object.assign(new Error("Rate limited"), { code: "RATE_LIMITED" });
    throw Object.assign(new Error(`Groq error ${response.status}: ${bodyText}`), { code: "API_ERROR" });
  }

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content || "";
  const cleaned = text.replace(/```json|```/g, "").trim();
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw Object.assign(new Error("Malformed response"), { code: "PARSE_ERROR" });
  }
  if (!Array.isArray(parsed.posts) || parsed.posts.length === 0) {
    throw Object.assign(new Error("Malformed response"), { code: "PARSE_ERROR" });
  }
  return parsed.posts.slice(0, count);
}

/* ------------------------------------------------------------------ */
/*  PUBLIC API                                                         */
/* ------------------------------------------------------------------ */
/**
 * Generates football content for a category. Always resolves (never
 * throws) — on any failure (missing key, invalid key, network failure,
 * timeout, rate limit, malformed response) it transparently falls back to
 * local mock content so the UI always has something to show, and returns
 * enough detail (`source`, `code`, `error`) for the caller to display a
 * toast without the app ever crashing.
 *
 * @param {object} opts
 * @param {string} opts.categoryId - internal category/tool id (e.g. "transfer")
 * @param {string} opts.categoryLabel - human label (e.g. "Transfer News")
 * @param {string} opts.input - the user's topic/prompt text
 * @param {number} [opts.count] - how many posts to generate (default 5)
 * @param {string[]} [opts.avoid] - existing posts to avoid repeating
 * @param {string} [opts.apiKeyOverride] - a key pasted into the UI, if any
 * @param {string} [opts.model] - Groq model id override
 */
export async function generateContent({ categoryId, categoryLabel, input, count = 5, avoid = [], apiKeyOverride, model, newsContext }) {
  const subject = input && input.trim() ? input.trim() : "the biggest story in football right now";
  const label = categoryLabel || CATEGORY_META[categoryId] || categoryId;
  const apiKey = resolveApiKey(apiKeyOverride);

  if (!apiKey) {
    return { posts: mockGenerate(categoryId, subject, count), source: "mock", error: null, code: "MISSING_KEY" };
  }

  try {
    const posts = await callGroq({ categoryLabel: label, subject, count, avoid, apiKey, model, newsContext });
    return { posts, source: "groq", error: null, code: null };
  } catch (err) {
    return { posts: mockGenerate(categoryId, subject, count), source: "mock", error: friendlyAiError(err.code), code: err.code || "UNKNOWN" };
  }
}

/** Convenience wrapper for regenerating a single post. */
export async function regenerateOnePost({ categoryId, categoryLabel, input, currentText, apiKeyOverride, model }) {
  const result = await generateContent({
    categoryId, categoryLabel, input, count: 1,
    avoid: currentText ? [currentText] : [], apiKeyOverride, model,
  });
  return { text: result.posts[0], source: result.source, error: result.error, code: result.code };
}

/* ------------------------------------------------------------------ */
/*  STREAMING                                                          */
/*  Groq's Chat Completions API is OpenAI-compatible, so `stream: true`  */
/*  returns Server-Sent Events. We can't stream clean partial JSON, so   */
/*  the streaming prompt asks for plain text posts separated by a       */
/*  unique delimiter line instead — that's what lets each post appear   */
/*  on screen progressively as it's written.                            */
/* ------------------------------------------------------------------ */
const STREAM_DELIMITER = "<<<POST_END>>>";

function buildStreamUserPrompt(categoryLabel, subject, count, avoid, newsContext) {
  const avoidBlock = avoid && avoid.length
    ? `\nDo not repeat or closely rephrase any of these already-used posts:\n${avoid.map((a) => `- ${a}`).join("\n")}`
    : "";
  const newsBlock = newsContext ? `\n\n${newsContext}` : "";
  return `Content category: ${categoryLabel}
Topic / input: "${subject}"${newsBlock}

Write ${count} distinct ${categoryLabel} posts about this topic, in authentic modern Football Twitter voice.${avoidBlock}

Output the ${count} posts as plain text only — no numbering, no bullet points, no JSON, no extra commentary or headers.
Put exactly this line on its own between each post (but not after the very last one): ${STREAM_DELIMITER}`;
}

/**
 * Streams football content for a category, invoking callbacks as tokens
 * arrive so the UI can render text progressively. Never throws for
 * expected failure modes — on any streaming problem it falls back to the
 * regular non-streaming `generateContent()` call so the user still gets a
 * complete result, just without the progressive reveal.
 *
 * @param {object} opts
 * @param {string} [opts.newsContext] - formatted real-news block (see newsService.formatNewsForPrompt) to ground generation in current events
 * @param {AbortSignal} [opts.signal] - lets the caller cancel mid-stream
 * @param {(index:number, text:string) => void} [opts.onPost] - fired once per completed post
 * @param {(index:number, partialText:string) => void} [opts.onPartial] - fired on every chunk for the in-progress post
 * @param {() => void} [opts.onStreamStart] - fired once the first byte arrives (confirms streaming is actually happening)
 */
export async function generateContentStream({
  categoryId, categoryLabel, input, count = 5, avoid = [], apiKeyOverride, model, newsContext,
  signal, onPost, onPartial, onStreamStart,
}) {
  const subject = input && input.trim() ? input.trim() : "the biggest story in football right now";
  const label = categoryLabel || CATEGORY_META[categoryId] || categoryId;
  const apiKey = resolveApiKey(apiKeyOverride);

  if (!apiKey) {
    const posts = mockGenerate(categoryId, subject, count);
    posts.forEach((p, i) => onPost && onPost(i, p));
    return { posts, source: "mock", error: null, code: "MISSING_KEY", streamed: false, aborted: false };
  }

  try {
    const posts = await streamGroq({
      categoryLabel: label, subject, count, avoid, apiKey, model, newsContext, signal, onPost, onPartial, onStreamStart,
    });
    return { posts, source: "groq", error: null, code: null, streamed: true, aborted: false };
  } catch (err) {
    if (err.code === "ABORTED") {
      return { posts: err.partialPosts || [], source: "groq", error: null, code: "ABORTED", streamed: true, aborted: true };
    }
    // Streaming failed for some other reason — fall back to the plain,
    // non-streaming call so the user still gets a full, valid result.
    const fallback = await generateContent({ categoryId, categoryLabel: label, input, count, avoid, apiKeyOverride, model, newsContext });
    fallback.posts.forEach((p, i) => onPost && onPost(i, p));
    return { ...fallback, streamed: false, aborted: false, error: fallback.error || friendlyAiError(err.code) };
  }
}

async function streamGroq({ categoryLabel, subject, count, avoid, apiKey, model, newsContext, signal, onPost, onPartial, onStreamStart }) {
  const controller = new AbortController();
  // Let the caller's own AbortSignal (Cancel button) also abort this controller.
  if (signal) signal.addEventListener("abort", () => controller.abort());
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: model || GROQ_MODEL,
        temperature: 0.9,
        max_tokens: 1200,
        stream: true,
        messages: [
          { role: "system", content: VOICE_SYSTEM_PROMPT },
          { role: "user", content: buildStreamUserPrompt(categoryLabel, subject, count, avoid, newsContext) },
        ],
      }),
    });
  } catch (err) {
    clearTimeout(timer);
    if (signal?.aborted || err.name === "AbortError") throw Object.assign(new Error("Aborted"), { code: "ABORTED", partialPosts: [] });
    throw Object.assign(new Error("Network error"), { code: "NETWORK_ERROR" });
  }

  if (!response.ok || !response.body || !response.body.getReader) {
    clearTimeout(timer);
    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      console.error(`[Pitchcraft] Groq API error ${response.status} ${response.statusText}:`, bodyText);
      if (response.status === 401) throw Object.assign(new Error("Invalid API key"), { code: "INVALID_KEY" });
      if (response.status === 429) throw Object.assign(new Error("Rate limited"), { code: "RATE_LIMITED" });
      throw Object.assign(new Error(`Groq error ${response.status}: ${bodyText}`), { code: "API_ERROR" });
    }
    throw Object.assign(new Error("Streaming unavailable"), { code: "NO_STREAM" });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = "";     // raw bytes-to-text buffer, split on SSE event boundaries
  let textBuffer = "";    // accumulated model output not yet split into posts
  const posts = [];
  let firstByte = true;

  function flushCompletedPosts(finalFlush) {
    const parts = textBuffer.split(STREAM_DELIMITER);
    // Keep the last part in the buffer (it may still be mid-stream) unless
    // this is the final flush at the end of the stream.
    const complete = finalFlush ? parts : parts.slice(0, -1);
    const remainder = finalFlush ? "" : parts[parts.length - 1];
    complete.forEach((raw) => {
      const text = raw.trim();
      if (!text) return;
      posts.push(text);
      onPost && onPost(posts.length - 1, text);
    });
    textBuffer = remainder;
    if (!finalFlush && onPartial) onPartial(posts.length, textBuffer.trim());
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (firstByte) { firstByte = false; onStreamStart && onStreamStart(); }

      sseBuffer += decoder.decode(value, { stream: true });
      const events = sseBuffer.split("\n\n");
      sseBuffer = events.pop() || "";

      for (const evt of events) {
        const line = evt.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const json = JSON.parse(payload);
          const delta = json?.choices?.[0]?.delta?.content;
          if (delta) {
            textBuffer += delta;
            if (textBuffer.includes(STREAM_DELIMITER)) flushCompletedPosts(false);
            else if (onPartial) onPartial(posts.length, textBuffer.trim());
          }
        } catch {
          // Ignore malformed SSE fragments — streaming is best-effort per chunk.
        }
      }

      if (posts.length >= count) break;
    }
  } catch (err) {
    clearTimeout(timer);
    reader.cancel().catch(() => {});
    if (controller.signal.aborted) throw Object.assign(new Error("Aborted"), { code: "ABORTED", partialPosts: posts });
    throw Object.assign(new Error("Network error"), { code: "NETWORK_ERROR" });
  }

  clearTimeout(timer);
  reader.cancel().catch(() => {}); // release the connection immediately once we have enough posts
  flushCompletedPosts(true);

  if (posts.length === 0) throw Object.assign(new Error("Malformed response"), { code: "PARSE_ERROR" });
  return posts.slice(0, count);
}
