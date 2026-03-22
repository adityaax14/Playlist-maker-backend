import mongoose from "mongoose";
import { Playlist } from "../models/playlist.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

import { PlaylistVideo } from "../models/video.model.js";
import { PlaylistRating } from "../models/playlistRating.model.js";

export const ratePlaylist = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const { rating } = req.body;
  const userId = req.user._id;

  let existing = await PlaylistRating.findOne({
    user: userId,
    playlist: playlistId
  });

  if (existing) {
    existing.rating = rating;
    await existing.save();
  } else {
    await PlaylistRating.create({
      user: userId,
      playlist: playlistId,
      rating
    });
  }

  await updatePlaylistRating(playlistId);

  res.json(new ApiResponse(200, null, "Rated"));
});


export const deleteRating = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const userId = req.user._id;

  await PlaylistRating.findOneAndDelete({
    user: userId,
    playlist: playlistId
  });

  await updatePlaylistRating(playlistId);

  res.json(new ApiResponse(200, null, "Rating removed"));
});

export const getPlaylistReviews = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;

  const ratings = await PlaylistRating.find({
    playlist: playlistId
  }).populate("user", "username");

  res.json(new ApiResponse(200, ratings));
});

const updatePlaylistRating = async (playlistId) => {
  const stats = await PlaylistRating.aggregate([
    {
      $match: {
        playlist: new mongoose.Types.ObjectId(playlistId)
      }
    },
    {
      $group: {
        _id: "$playlist",
        avgRating: { $avg: "$rating" },
        count: { $sum: 1 }
      }
    }
  ]);

  await Playlist.findByIdAndUpdate(playlistId, {
    averageRating: stats[0]?.avgRating || 0,
    ratingsCount: stats[0]?.count || 0
  });
};