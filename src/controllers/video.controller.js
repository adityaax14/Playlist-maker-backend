import {  PlaylistVideo } from "../models/video.model.js";
import { Playlist } from "../models/playlist.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { fetchYoutubeMetadata } from "../utils/youtube.js";
export const addVideoToPlaylist = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const {  youtubeVideoId} = req.body;

  if ( !youtubeVideoId) {
    throw new ApiError(400, "Title and YouTube video ID are required");
  }

  const playlist = await Playlist.findById(playlistId);

  if (!playlist) {
    throw new ApiError(404, "Playlist not found");
  }

  if (playlist.creator.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Only creator can add videos");
  }
  const metadata=await fetchYoutubeMetadata(youtubeVideoId);

  const thumbnailUrl = `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`;
  const existing = await PlaylistVideo.findOne({
  playlist: playlistId,
  youtubeVideoId
});

if (existing) {
  throw new ApiError(400, "Video already exists in playlist");
}


  const video = await PlaylistVideo.create({
    title:metadata.title,

    description:"",
    youtubeVideoId,
    thumbnailUrl:metadata.thumbnail,
    duration: metadata.duration,
    order: playlist.totalVideos + 1,
    playlist: playlistId
  });

  playlist.videos.push(video._id);
  playlist.totalVideos += 1;
  playlist.totalDuration += metadata.duration || 0;

  await playlist.save();

  return res.status(201).json(
    new ApiResponse(201, video, "Video added successfully")
  );
});


export const getVideoById= asyncHandler(async(req,res)=>{
   const {playlistId,videoId}=req.params;
   const video=await PlaylistVideo.findById(videoId);
    if (!video) {
    throw new ApiError(404, "video not found");
  }

  return res.status(200).json(
    new ApiResponse(200, video, "video fetched successfully")
  );
});

export const deleteVideoFromPlaylist = asyncHandler(async (req, res) => {
  const { playlistId, videoId } = req.params;

  const playlist = await Playlist.findById(playlistId);
  if (!playlist) {
    throw new ApiError(404, "Playlist not found");
  }

  if (playlist.creator.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Only creator can delete videos");
  }

  const video = await PlaylistVideo.findById(videoId);
  if (!video) {
    throw new ApiError(404, "Video not found in playlist");
  }

  const videoDuration = video.duration || 0;

  await PlaylistVideo.deleteOne({ _id: videoId });

  playlist.videos.pull(videoId);
  playlist.totalDuration -= videoDuration;
  playlist.totalVideos -= 1;

  await playlist.save();

  // Reorder remaining videos
  const remainingVideos = await PlaylistVideo
    .find({ playlist: playlistId })
    .sort({ order: 1 });

  for (let i = 0; i < remainingVideos.length; i++) {
    remainingVideos[i].order = i + 1;
    await remainingVideos[i].save();
  }

  return res.status(200).json(
    new ApiResponse(200, null, "Video deleted successfully")
  );
});