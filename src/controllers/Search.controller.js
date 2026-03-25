/* ═══════════════════════════════════════════════════════
   search.controller.js  —  YouTube-grade fuzzy search
   ═══════════════════════════════════════════════════════ */
import mongoose from "mongoose";
import { Playlist } from "../models/playlist.model.js";
import { PlaylistVideo } from "../models/video.model.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/* ─── Helpers ─────────────────────────────────────────── */

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Levenshtein distance — how many edits to turn a → b
function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

// Similarity 0–1 based on edit distance
function similarity(a, b) {
  const dist = levenshtein(a, b);
  const maxLen = Math.max(a.length, b.length);
  return maxLen === 0 ? 1 : 1 - dist / maxLen;
}

// Character n-grams for a string (bigrams + trigrams)
function getNgrams(str, n = 2) {
  const grams = new Set();
  for (let i = 0; i <= str.length - n; i++) {
    grams.add(str.slice(i, i + n));
  }
  return grams;
}

// Jaccard similarity between two n-gram sets
function ngramSimilarity(a, b, n = 2) {
  const ga = getNgrams(a, n);
  const gb = getNgrams(b, n);
  if (ga.size === 0 && gb.size === 0) return 1;
  let intersection = 0;
  for (const g of ga) if (gb.has(g)) intersection++;
  const union = ga.size + gb.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// Best fuzzy score between a query term and all words in a target string
function bestFuzzyScore(queryTerm, targetStr) {
  const targetWords = targetStr.toLowerCase().split(/\W+/).filter(Boolean);
  let best = 0;
  for (const word of targetWords) {
    // Levenshtein similarity
    const lev = similarity(queryTerm, word);
    // Bigram similarity
    const bi = ngramSimilarity(queryTerm, word, 2);
    // Prefix bonus: "dsr" vs "dsa" both start with "ds"
    let prefixBonus = 0;
    const prefixLen = Math.min(queryTerm.length, word.length);
    let matchedPrefix = 0;
    for (let i = 0; i < prefixLen; i++) {
      if (queryTerm[i] === word[i]) matchedPrefix++;
      else break;
    }
    prefixBonus = matchedPrefix / Math.max(queryTerm.length, word.length);

    const combined = lev * 0.5 + bi * 0.3 + prefixBonus * 0.2;
    if (combined > best) best = combined;
  }
  return best;
}

// Threshold: how similar must a term be to count as a match
const FUZZY_THRESHOLD = 0.55;

/* ─── Score a single playlist against query ──────────── */
function scorePlaylist(p, terms, phrase) {
  const titleL   = (p.title           || "").toLowerCase();
  const descL    = (p.description     || "").toLowerCase();
  const creatorL = (p.creator?.username || "").toLowerCase();
  let score = 0;

  // ① Exact full-phrase match in title → massive boost
  if (titleL === phrase)           score += 300;
  else if (titleL.startsWith(phrase)) score += 200;
  else if (titleL.includes(phrase))   score += 100;

  // ② Exact phrase in description
  if (descL.includes(phrase)) score += 40;

  // ③ Per-term fuzzy scoring
  for (const term of terms) {
    // — Title fuzzy
    const titleFuzz = bestFuzzyScore(term, titleL);
    if (titleFuzz >= FUZZY_THRESHOLD) {
      // Scale: exact word match (1.0) → 60 pts; fuzzy hit → proportional
      score += titleFuzz * 60;

      // Extra: exact word boundary match in title
      const exactWordRe = new RegExp(`\\b${escapeRegex(term)}\\b`, "i");
      if (exactWordRe.test(titleL)) score += 30;
    }

    // — Description fuzzy
    const descFuzz = bestFuzzyScore(term, descL);
    if (descFuzz >= FUZZY_THRESHOLD) score += descFuzz * 20;

    // — Creator fuzzy
    const creatorFuzz = bestFuzzyScore(term, creatorL);
    if (creatorFuzz >= FUZZY_THRESHOLD) score += creatorFuzz * 35;
  }

  // ④ Quality signals (mild — don't let views/rating dominate relevance)
  score += (p.averageRating || 0) * 6;
  score += Math.log10((p.views || 0) + 1) * 4;

  return score;
}

/* ═══════════════════════════════════════════════════════
   SEARCH PLAYLISTS
   ═══════════════════════════════════════════════════════ */
export const searchPlaylists = asyncHandler(async (req, res) => {
  const { q = "", page = 1,  sort = "relevance" } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));

  if (!q.trim()) {
    return res.json(new ApiResponse(200, {
      results: [],
      pagination: { total: 0, page: pageNum, totalPages: 0 }
    }));
  }

  const phrase = q.trim().toLowerCase();
  const terms  = [...new Set(phrase.split(/\W+/).filter(Boolean))];

  // Wide-net DB fetch: pull ALL public playlists with creator + first thumb
  // For large datasets, add a text-index pre-filter here
  const allPlaylists = await Playlist.find({ isPublic: true })
    .populate("creator", "username")
    .populate({ path: "videos", select: "thumbnailUrl youtubeVideoId" })
    .lean();

  // Score every playlist
  const scored = allPlaylists
    .map(p => ({ ...p, _score: scorePlaylist(p, terms, phrase) }))
    .filter(p => p._score >= 5); // minimum relevance gate

  // Sort
  if (sort === "views")        scored.sort((a, b) => (b.views || 0) - (a.views || 0));
  else if (sort === "rating")  scored.sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0));
  else if (sort === "newest")  scored.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  else                         scored.sort((a, b) => b._score - a._score);

  const total      = scored.length;
  const totalPages = Math.ceil(total / limitNum);
  // In searchPlaylists, replace the final results map:
const results = paginated.map(({ _score, ...rest }) => ({
  ...rest,
  videos: rest.videos?.slice(0, 1) ?? []   // ✅ only send first video
}));

  return res.json(new ApiResponse(200, {
    results,
    pagination: { total, page: pageNum, totalPages, hasNext: pageNum < totalPages, hasPrev: pageNum > 1 }
  }, "Search results"));
});

/* ═══════════════════════════════════════════════════════
   SEARCH VIDEOS
   ═══════════════════════════════════════════════════════ */
export const searchVideos = asyncHandler(async (req, res) => {
  const { q = "", page = 1, limit = 20 } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Number(limit));

  if (!q.trim()) {
    return res.json(new ApiResponse(200, { results: [], pagination: { total: 0 } }));
  }

  const phrase = q.trim().toLowerCase();
  const terms  = [...new Set(phrase.split(/\W+/).filter(Boolean))];

  const allVideos = await PlaylistVideo.find({})
    .populate({
      path: "playlist",
      select: "title isPublic creator",
      populate: { path: "creator", select: "username" }
    })
    .lean();

  const scored = allVideos
    .filter(v => v.playlist?.isPublic)
    .map(v => {
      const titleL = (v.title || "").toLowerCase();
      let score = titleL === phrase ? 300 : titleL.includes(phrase) ? 100 : 0;
      for (const term of terms) {
        const fuzz = bestFuzzyScore(term, titleL);
        if (fuzz >= FUZZY_THRESHOLD) score += fuzz * 60;
      }
      return { ...v, _score: score };
    })
    .filter(v => v._score >= 5)
    .sort((a, b) => b._score - a._score);

  const total    = scored.length;
  const results  = scored
    .slice((pageNum - 1) * limitNum, pageNum * limitNum)
    .map(({ _score, ...rest }) => rest);

  return res.json(new ApiResponse(200, {
    results,
    pagination: { total, page: pageNum, totalPages: Math.ceil(total / limitNum) }
  }));
});