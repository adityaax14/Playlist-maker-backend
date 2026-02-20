import { PlaylistGoal } from "../models/playlistGoal.model.js";
import { PlaylistVideo } from "../models/video.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { VideoProgress } from "../models/videoProgress.model.js";
import { DailyWatch } from "../models/dailyWatch.model.js";



export const setPlaylistGoal= asyncHandler(async(req,res)=>{
   const {playlistId}=req.params;
    const { goalType, targetDays, dailyTargetHours } = req.body;
  const userId = req.user._id;
  if (!goalType)
    throw new ApiError(400, "Goal type required");
  const videos = await PlaylistVideo.find({ playlist: playlistId });
   const totalSeconds = videos.reduce(
    (sum, v) => sum + (v.duration || 0),
    0
  );
  let endDate;

  if (goalType === "days") {
    if (!targetDays)
      throw new ApiError(400, "Target days required");

    endDate = new Date();
    endDate.setDate(endDate.getDate() + targetDays);
  }
   if (goalType === "daily_hours") {
    if (!dailyTargetHours)
      throw new ApiError(400, "Daily hours required");

    const totalHours = totalSeconds / 3600;
    const daysNeeded = Math.ceil(
      totalHours / dailyTargetHours
    );

    endDate = new Date();
    endDate.setDate(endDate.getDate() + daysNeeded);
  }
  const goal = await PlaylistGoal.findOneAndUpdate(
    { user: userId, playlist: playlistId },
    {
      goalType,
      targetDays,
      dailyTargetHours,
      startDate: new Date(),
      endDate
    },
    { new: true, upsert: true }
  );

  return res
    .status(200)
    .json(new ApiResponse(200, goal, "Goal set"));
})

export const getGoalStatus = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const userId = req.user._id;

  const goal = await PlaylistGoal.findOne({
    user: userId,
    playlist: playlistId
  });

  if (!goal)
    return res.json(
      new ApiResponse(200, null, "No goal set")
    );

  const videos = await PlaylistVideo.find({
    playlist: playlistId
  });

  const totalSeconds = videos.reduce(
    (sum, v) => sum + (v.duration || 0),
    0
  );

  const progress = await VideoProgress.find({
    playlist: playlistId,
    user: userId
  });

  /* ---------------- WATCHED TIME ---------------- */

  let watchedSeconds = 0;

  for (const video of videos) {
    const p = progress.find(
      (pr) => pr.video.toString() === video._id.toString()
    );

    if (!p) continue;

    if (p.completed) {
      watchedSeconds += video.duration;
    } else {
      watchedSeconds += p.watchedSeconds || 0;
    }
  }

  /* ---------------- GOAL PROGRESS ---------------- */

  const today = new Date();

  const daysPassed = Math.max(
    1,
    Math.ceil(
      (today - goal.startDate) /
        (1000 * 60 * 60 * 24)
    )
  );

  const totalDays =
    goal.goalType === "days"
      ? goal.targetDays
      : Math.ceil(
          (totalSeconds / 3600) /
            goal.dailyTargetHours
        );

  const requiredPerDay = totalSeconds / totalDays;

  const expectedByNow =
    requiredPerDay * daysPassed;

  const difference =
    watchedSeconds - expectedByNow;

  const remainingSeconds =
    totalSeconds - watchedSeconds;

  const remainingDays = Math.max(
    1,
    totalDays - daysPassed
  );

  const newRequiredPerDay =
    remainingSeconds / remainingDays;

  /* ---------------- STREAK & BURN RATE ---------------- */

  const records = await DailyWatch.find({
    user: userId,
    playlist: playlistId
  }).sort({ date: -1 });

  const last7Days = records.slice(0, 7);

  let burnRatePerDay = 0;
  let burnRateMinutes = 0;

  if (last7Days.length > 0) {
    const total7Seconds = last7Days.reduce(
      (sum, r) => sum + r.secondsWatched,
      0
    );

    burnRatePerDay =
      total7Seconds / last7Days.length;

    burnRateMinutes = Math.round(
      burnRatePerDay / 60
    );
  }

  /* ---------------- PROJECTION ---------------- */

  let estimatedDaysToFinish = null;
  let estimatedFinishDate = null;

  if (burnRatePerDay > 0) {
    estimatedDaysToFinish =
      remainingSeconds / burnRatePerDay;

    const finishDate = new Date();
    finishDate.setDate(
      finishDate.getDate() +
        Math.ceil(estimatedDaysToFinish)
    );

    estimatedFinishDate = finishDate;
  }

  return res.json(
    new ApiResponse(200, {
      totalSeconds,
      watchedSeconds,
      daysPassed,
      totalDays,
      expectedByNow,
      difference,
      status:
        difference >= 0
          ? "ahead"
          : "behind",
      remainingSeconds,
      newRequiredPerDay,
      burnRateMinutes,
      estimatedDaysToFinish,
      estimatedFinishDate
    })
  );
});

export const getStreak= asyncHandler(async(req,res)=>{
   const {playlistId}= req.params;
   const userId= req.user._id;

    const records = await DailyWatch.find({
    user: userId,
    playlist: playlistId
  }).sort({ date: -1 });

   let streak = 0;
  let currentDate = new Date();

    for (let i = 0; i < records.length; i++) {
    const expectedDate = new Date(currentDate);
    expectedDate.setDate(currentDate.getDate() - i);

    const expectedStr = expectedDate.toISOString().split("T")[0];

    if (records[i].date === expectedStr) {
      streak++;
    } else {
      break;
    }
  }

  

  res.json({ streak });
});

export const getProgressChart = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const userId = req.user._id;

  const records = await DailyWatch.find({
    user: userId,
    playlist: playlistId
  }).sort({ date: 1 });

  const chartData = records.map(r => ({
    date: r.date,
    minutes: Math.round(r.secondsWatched / 60)
  }));

  res.json(chartData);
});