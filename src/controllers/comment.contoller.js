import mongoose from "mongoose";
import { Playlist } from "../models/playlist.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { LessonProgress } from "../models/lessonProgress.model.js";
import { PlaylistVideo } from "../models/video.model.js";
import { PlaylistRating } from "../models/playlistRating.model.js";
import { PlaylistComment } from "../models/comment.model.js";

export const addPlaylistComment = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const { text } = req.body;

  const comment = await PlaylistComment.create({
    playlist: playlistId,
    user: req.user._id,
    text
  });

  return res.status(201).json(
    new ApiResponse(201, comment)
  );
});

export const getPlaylistComments = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;

  const comments = await PlaylistComment.find({ playlist: playlistId })
    .populate("user", "username")
    .sort({ createdAt: -1 });

  return res.json(
    new ApiResponse(200, comments)
  );
});

