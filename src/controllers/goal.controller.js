import { PlaylistGoal } from "../models/playlistGoal.model.js";
import { PlaylistVideo } from "../models/video.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { VideoProgress } from "../models/videoProgress.model.js";
import { DailyWatch } from "../models/dailyWatch.model.js";



export const setPlaylistGoal= asyncHandler(async(req,res)=>{
   const {playlistId}=req.params;
    const { goalType, targetDays, dailyTargetMinutes,targetDate } = req.body;
  const userId = req.user._id;
  if (!goalType)
    throw new ApiError(400, "Goal type required");
  const videos = await PlaylistVideo.find({ playlist: playlistId });
   const totalSeconds = videos.reduce(
    (sum, v) => sum + (v.duration || 0),
    0
  );
  if (totalSeconds === 0) {
    throw new ApiError(400, "Playlist has no videos");
  }

  let totalDays;
  let endDate = new Date();

  if (goalType === "days") {
    if (!targetDays)
      throw new ApiError(400, "Target days required");
    totalDays=targetDays;
   
    endDate.setDate(endDate.getDate() + targetDays);
  }
   if (goalType === "daily_minutes") {
    if (!dailyTargetMinutes)
      throw new ApiError(400, "Daily minutes required");

    const totalMinutes = totalSeconds / 60;
     totalDays = Math.ceil(totalMinutes / dailyTargetMinutes);

    endDate.setDate(endDate.getDate() + totalDays);
  }

   else if (goalType === "target_date") {
    if (!targetDate)
      throw new ApiError(400, "Target date required");

    endDate = new Date(targetDate);

    totalDays = Math.ceil(
      (endDate - new Date()) / (1000 * 60 * 60 * 24)
    );

    if (totalDays <= 0) {
      throw new ApiError(400, "Target date must be in future");
    }
  }

  else {
    throw new ApiError(400, "Invalid goal type");
  }
  const goal = await PlaylistGoal.findOneAndUpdate(
    { user: userId, playlist: playlistId },
    {
      goalType,
      targetDays,
      dailyTargetMinutes,
      startDate: new Date(),
      endDate
    },
    { new: true, upsert: true }
  );

 const requiredPerDaySeconds = totalSeconds / totalDays;

  return res.status(200).json(
    new ApiResponse(200, {
      goal,
      summary: {
        totalDays,
        dailyRequiredMinutes: Math.ceil(requiredPerDaySeconds / 60),
        endDate
      }
    }, "Goal set successfully")
  );
})

export const getGoalStatus = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const userId = req.user._id;

  const goal = await PlaylistGoal.findOne({
    user: userId,
    playlist: playlistId
  });

  if (!goal)
    return res.json(new ApiResponse(200, null, "No goal set"));

  /* ---------------- TOTAL CONTENT ---------------- */

  const videos = await PlaylistVideo.find({ playlist: playlistId });

  const totalSeconds = videos.reduce(
    (sum, v) => sum + (v.duration || 0),
    0
  );

  /* ---------------- WATCHED ---------------- */

  const progress = await VideoProgress.find({
    playlist: playlistId,
    user: userId
  });

  let watchedSeconds = 0;

  for (const video of videos) {
    const p = progress.find(
      (pr) => pr.video.toString() === video._id.toString()
    );

    if (!p) continue;

    if (p.completed) watchedSeconds += video.duration;
    else watchedSeconds += p.watchedSeconds || 0;
  }

  /* ---------------- TOTAL DAYS ---------------- */

  let totalDays;

  if (goal.goalType === "days") {
    totalDays = goal.targetDays;
  } else if (goal.goalType === "daily_minutes") {
    totalDays = Math.ceil(
      (totalSeconds / 60) / goal.dailyTargetMinutes
    );
  } else {
    totalDays = Math.ceil(
      (new Date(goal.endDate) - new Date(goal.startDate)) /
      (1000 * 60 * 60 * 24)
    );
  }

  /* ---------------- TIME ---------------- */

  const today = new Date();

  const daysPassed = Math.max(
    1,
    Math.ceil((today - goal.startDate) / (1000 * 60 * 60 * 24))
  );

  const requiredPerDay = totalSeconds / totalDays;

  const expectedByNow = requiredPerDay * daysPassed;

  const difference = watchedSeconds - expectedByNow;

  /* ---------------- STATUS ---------------- */

  let status;
  const percentDiff = difference / expectedByNow;

  if (percentDiff >= 0.1) status = "ahead";
  else if (percentDiff >= -0.1) status = "on_track";
  else status = "behind";

  /* ---------------- TODAY DATA ---------------- */

  const todayStr = new Date().toISOString().split("T")[0];

  const todayRecord = await DailyWatch.findOne({
    user: userId,
    playlist: playlistId,
    date: todayStr
  });

  const todayWatchSeconds = todayRecord?.secondsWatched || 0;

  const todayTargetSeconds = requiredPerDay;

  const todayDiffSeconds = todayWatchSeconds - todayTargetSeconds;

  /* ---------------- METRICS ---------------- */

  const yourPaceMinutes = Math.round(
    (watchedSeconds / daysPassed) / 60
  );

  const todayActualMinutes = Math.round(todayWatchSeconds / 60);

  const todayTargetMinutes = Math.ceil(todayTargetSeconds / 60);

  const todayDiffMinutes = Math.round(todayDiffSeconds / 60);

  const backlogSeconds = 
    
    expectedByNow - watchedSeconds;
  

  const backlogMinutes = Math.ceil(backlogSeconds / 60);

  /* ---------------- BURN RATE (FIXED) ---------------- */

  const records = await DailyWatch.find({
    user: userId,
    playlist: playlistId
  }).sort({ date: -1 });

  const last7Days = records.slice(0, 7);

  let burnRatePerDay = 0;

  if (last7Days.length > 0) {
    const total7Seconds = last7Days.reduce(
      (sum, r) => sum + r.secondsWatched,
      0
    );

    burnRatePerDay = total7Seconds / last7Days.length;
  }

  const burnRateMinutes = Math.round(burnRatePerDay / 60);

  /* ---------------- PROJECTION ---------------- */

  let estimatedFinishDate = null;

  if (burnRatePerDay > 0) {
    const remainingSeconds = totalSeconds - watchedSeconds;

    const estimatedDaysToFinish =
      remainingSeconds / burnRatePerDay;

    const finishDate = new Date();
    finishDate.setDate(
      finishDate.getDate() + Math.ceil(estimatedDaysToFinish)
    );

    estimatedFinishDate = finishDate;
  }

  /* ---------------- RESPONSE ---------------- */

  return res.json(
    new ApiResponse(200, {
      status,

      todayActualMinutes,
      todayTargetMinutes,
      todayDiffMinutes,

      yourPaceMinutes,

      backlogMinutes,

      burnRateMinutes,

      projectedFinishDate: estimatedFinishDate,
      projectedMessage: estimatedFinishDate
        ? `You'll finish on ${estimatedFinishDate.toDateString()}`
        : "Not enough data yet"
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

  const goal = await PlaylistGoal.findOne({
    user: userId,
    playlist: playlistId
  });

  if (!goal) {
    return res.json([]);
  }

  /* ---------------- TOTAL CONTENT ---------------- */

  const videos = await PlaylistVideo.find({ playlist: playlistId });

  const totalSeconds = videos.reduce(
    (sum, v) => sum + (v.duration || 0),
    0
  );

  /* ---------------- TOTAL DAYS ---------------- */

  let totalDays;

  if (goal.goalType === "days") {
    totalDays = goal.targetDays;
  }
  else if (goal.goalType === "daily_minutes") {
    totalDays = Math.ceil(
      (totalSeconds / 60) / goal.dailyTargetMinutes
    );
  }
  else {
    totalDays = Math.ceil(
      (new Date(goal.endDate) - new Date(goal.startDate)) /
      (1000 * 60 * 60 * 24)
    );
  }

  const requiredPerDay = totalSeconds / totalDays;

  /* ---------------- DAILY RECORDS ---------------- */

  const records = await DailyWatch.find({
    user: userId,
    playlist: playlistId
  }).sort({ date: 1 });

  let cumulativeActual = 0;

  const chartData = records.map((r, index) => {
    const actualSeconds = r.secondsWatched;
    cumulativeActual += actualSeconds;

    const dayIndex = index + 1;

    const expectedCumulative = requiredPerDay * dayIndex;

    return {
      date: r.date,

      // daily
      actualMinutes: Math.round(actualSeconds / 60),
      targetMinutes: Math.round(requiredPerDay / 60),

      // cumulative (IMPORTANT)
      cumulativeActualMinutes: Math.round(cumulativeActual / 60),
      cumulativeExpectedMinutes: Math.round(expectedCumulative / 60),

      // gap (for visualization)
      gapMinutes: Math.round(
        (cumulativeActual - expectedCumulative) / 60
      )
    };
  });

  return res.json(chartData);
});