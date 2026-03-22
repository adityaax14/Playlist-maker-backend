import mongoose from "mongoose";
import { Playlist } from "../models/playlist.model.js";
import { PlaylistVideo } from "../models/video.model.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/* ═══════════════════════════════════════════════════════
   SEARCH PLAYLISTS
   Scores each playlist by:
     • Full-phrase match in title        → 100 pts
     • Word match in title               → 40 pts per word
     • Word match in description         → 15 pts per word
     • Word match in creator username    → 25 pts per word
     • averageRating bonus               → rating * 8
     • views bonus (log-scaled)          → log10(views+1) * 5
   ═══════════════════════════════════════════════════════ */
export const searchPlaylists = asyncHandler(async (req, res) => {
  const { q = "", page = 1, limit = 20, sort = "relevance" } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));

  if (!q.trim()) {
    return res.json(new ApiResponse(200, { results: [], pagination: { total: 0, page: pageNum, totalPages: 0 } }, "No query"));
  }

  // Tokenise: split on non-word chars, lowercase, dedupe, drop empties
  const rawTerms = q.trim().toLowerCase().split(/\W+/).filter(Boolean);
  const terms    = [...new Set(rawTerms)];
  const phrase   = q.trim().toLowerCase();

  // Build a regex OR pattern for a MongoDB initial filter (wide net)
  const regexPattern = terms.map(t => escapeRegex(t)).join("|");
  const regexOr      = new RegExp(regexPattern, "i");

  // Pull matching playlists (public only) with creator + first video thumb
  const candidates = await Playlist.find({
    isPublic: true,
    $or: [
      { title:       regexOr },
      { description: regexOr },
    ]
  })
  .populate("creator", "username")
  .populate({ path: "videos", select: "thumbnailUrl youtubeVideoId", options: { limit: 1 } })
  .lean();

  // Also pull playlists whose creator username matches
  const creatorMatches = await Playlist.find({ isPublic: true })
    .populate({
      path: "creator",
      match: { username: regexOr },
      select: "username"
    })
    .populate({ path: "videos", select: "thumbnailUrl youtubeVideoId", options: { limit: 1 } })
    .lean();

  // Merge & deduplicate by _id
  const seen = new Set();
  const pool = [];
  for (const p of [...candidates, ...creatorMatches]) {
    if (!p.creator) continue; // filtered out by populate match
    const id = p._id.toString();
    if (!seen.has(id)) { seen.add(id); pool.push(p); }
  }

  // Score each playlist
  const scored = pool.map(p => {
    const titleLower    = (p.title       || "").toLowerCase();
    const descLower     = (p.description || "").toLowerCase();
    const creatorLower  = (p.creator?.username || "").toLowerCase();

    let score = 0;

    // Phrase match in title (highest signal)
    if (titleLower.includes(phrase)) score += 100;

    // Per-term scoring
    for (const term of terms) {
      // Title: count occurrences
      const titleOccurrences = (titleLower.match(new RegExp(escapeRegex(term), "g")) || []).length;
      score += titleOccurrences * 40;

      // Description
      const descOccurrences = (descLower.match(new RegExp(escapeRegex(term), "g")) || []).length;
      score += Math.min(descOccurrences, 5) * 15; // cap at 5 to avoid spam

      // Creator username
      if (creatorLower.includes(term)) score += 25;
    }

    // Quality signals
    const rating = p.averageRating || 0;
    const views  = p.views || 0;
    score += rating * 8;
    score += Math.log10(views + 1) * 5;

    return { ...p, _score: score };
  });

  // Filter out zero-score (shouldn't happen but safety net)
  const relevant = scored.filter(p => p._score > 0);

  // Sort
  if (sort === "views")  relevant.sort((a, b) => (b.views || 0) - (a.views || 0));
  else if (sort === "rating") relevant.sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0));
  else if (sort === "newest") relevant.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  else relevant.sort((a, b) => b._score - a._score); // relevance (default)

  // Paginate
  const total      = relevant.length;
  const totalPages = Math.ceil(total / limitNum);
  const paginated  = relevant.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  // Clean up internal _score before sending
  const results = paginated.map(({ _score, ...rest }) => rest);

  return res.json(new ApiResponse(200, {
    results,
    pagination: { total, page: pageNum, totalPages, hasNext: pageNum < totalPages, hasPrev: pageNum > 1 }
  }, "Search results"));
});

/* ═══════════════════════════════════════════════════════
   SEARCH VIDEOS (across all playlists)
   ═══════════════════════════════════════════════════════ */
export const searchVideos = asyncHandler(async (req, res) => {
  const { q = "", page = 1, limit = 20 } = req.query;
  const pageNum  = Math.max(1, Number(page));
  const limitNum = Math.min(50, Number(limit));

  if (!q.trim()) {
    return res.json(new ApiResponse(200, { results: [], pagination: { total: 0 } }));
  }

  const terms        = [...new Set(q.trim().toLowerCase().split(/\W+/).filter(Boolean))];
  const regexPattern = terms.map(t => escapeRegex(t)).join("|");
  const regexOr      = new RegExp(regexPattern, "i");

  const videos = await PlaylistVideo.find({
    title: regexOr
  })
  .populate({ path: "playlist", select: "title isPublic creator", populate: { path: "creator", select: "username" } })
  .lean();

  // Filter to public playlists only
  const publicVideos = videos.filter(v => v.playlist?.isPublic);

  // Score
  const scored = publicVideos.map(v => {
    const titleLower = (v.title || "").toLowerCase();
    const phrase     = q.trim().toLowerCase();
    let score = titleLower.includes(phrase) ? 100 : 0;
    for (const term of terms) {
      const occ = (titleLower.match(new RegExp(escapeRegex(term), "g")) || []).length;
      score += occ * 40;
    }
    return { ...v, _score: score };
  }).sort((a, b) => b._score - a._score);

  const total    = scored.length;
  const paginated = scored.slice((pageNum - 1) * limitNum, pageNum * limitNum)
                          .map(({ _score, ...rest }) => rest);

  return res.json(new ApiResponse(200, {
    results: paginated,
    pagination: { total, page: pageNum, totalPages: Math.ceil(total / limitNum) }
  }));
});

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}