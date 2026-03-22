import { VideoProgress } from "../models/videoProgress.model.js";
import { PlaylistVideo } from "../models/video.model.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { DailyWatch } from "../models/dailyWatch.model.js";

export const updateVideoProgress = asyncHandler(async (req, res) => {
  const { playlistId, videoId } = req.params;
  const { seconds } = req.body;
  const userId = req.user._id;

  if (seconds == null) {
    throw new ApiError(400, "Seconds required");
  }

  let progress = await VideoProgress.findOne({
    user: userId,
    playlist: playlistId,
    video: videoId
  });

  let delta=0;

  if (!progress) {
    progress = await VideoProgress.create({
      user: userId,
      playlist: playlistId,
      video: videoId,
      watchedSeconds: seconds,
      completed: false
    });
    delta=seconds;
  } else {
     const previousSeconds = progress.watchedSeconds || 0;

    const newSeconds = Math.max(previousSeconds, seconds);

    delta = newSeconds - previousSeconds;

    progress.watchedSeconds = newSeconds;
  }

  progress.lastAccessedAt = new Date();

 
  const video = await PlaylistVideo.findById(videoId);

  if (video && video.duration) {
    const required = video.duration * 0.9;

    if (progress.watchedSeconds >= required) {
      progress.completed = true;
    }
  }

  await progress.save();

  if(delta>0){
    const today = new Date().toISOString().split("T")[0];

    await DailyWatch.findOneAndUpdate(
      {
        user: userId,
        playlist: playlistId,
        date: today
      },
      {
        $inc: { secondsWatched: delta }
      },
      { upsert: true }
    );
  }

  return res
    .status(200)
    .json(new ApiResponse(200, progress, "Progress updated"));
});

export const getVideoProgress= asyncHandler(async(req,res)=>{
  const { playlistId, videoId } = req.params;
  const userId = req.user._id;

   const progress = await VideoProgress.findOne({
    user: userId,
    playlist: playlistId,
    video: videoId
  });

  return res.status(200).json(
    new ApiResponse(200, progress || null, "Progress fetched")
  );
});

export const getPlaylistProgress= asyncHandler(async(req,res)=>{
  const {playlistId}=req.params;
  const userId=req.user._id;
  const totalVideos= await PlaylistVideo.countDocuments({
    playlist:playlistId
  });
  const completedVideos= await VideoProgress.countDocuments({
    playlist:playlistId,
    user:userId,
    completed:true
  });
    const percent =
    totalVideos === 0
      ? 0
      : Math.round((completedVideos / totalVideos) * 100);

      const videoProgress= await VideoProgress.find({
        playlist:playlistId,
        user:userId
      }).select("video completed watchedSeconds");
      
      const progressMap={};
      videoProgress.forEach((p)=>{
        progressMap[p.video.toString()]={
          completed:p.completed,
          seconds:p.watchedSeconds
        };
      });

      const lastVideo = await VideoProgress.findOne({
    playlist: playlistId,
    user: userId
  })
    .sort({ lastAccessedAt: -1 })
    .select("video");




  return res.status(200).json(
    new ApiResponse(200, {
      totalVideos,
      completedVideos,
      percent,
      lastVideoId: lastVideo?.video || null,
      videoProgress:progressMap
    })
  );
});

export const markVideoCompleted = asyncHandler(async (req, res) => {
  const { playlistId, videoId } = req.params;
  const userId = req.user._id;

  const video = await PlaylistVideo.findById(videoId);
  if (!video) throw new ApiError(404, "Video not found");

  let progress = await VideoProgress.findOne({
    user: userId,
    playlist: playlistId,
    video: videoId
  });

  const todayStr = new Date().toISOString().split("T")[0];

  if (!progress) {
    // FIRST TIME → mark completed directly
    progress = await VideoProgress.create({
      user: userId,
      playlist: playlistId,
      video: videoId,
      watchedSeconds: video.duration,
      completed: true
    });

    // ✅ ADD TO DAILY WATCH
    await DailyWatch.findOneAndUpdate(
      { user: userId, playlist: playlistId, date: todayStr },
      { $inc: { secondsWatched: video.duration } },
      { upsert: true }
    );
  } else {
    const wasCompleted = progress.completed;

    // toggle
    progress.completed = !progress.completed;

    if (progress.completed) {
      // ✅ MARK COMPLETE → add full duration
      progress.watchedSeconds = video.duration;

      await DailyWatch.findOneAndUpdate(
        { user: userId, playlist: playlistId, date: todayStr },
        { $inc: { secondsWatched: video.duration } },
        { upsert: true }
      );
    } else {
      // ❌ UNMARK → remove duration
      progress.watchedSeconds = 0;

      await DailyWatch.findOneAndUpdate(
        { user: userId, playlist: playlistId, date: todayStr },
        { $inc: { secondsWatched: -video.duration } }
      );
    }

    await progress.save();
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      { completed: progress.completed },
      progress.completed
        ? "Video marked completed"
        : "Video marked in progress"
    )
  );
});