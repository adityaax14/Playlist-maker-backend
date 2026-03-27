import { PlaylistGoal } from "../models/playlistGoal.model.js";
import { PlaylistVideo } from "../models/video.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { VideoProgress } from "../models/videoProgress.model.js";
import { DailyWatch } from "../models/dailyWatch.model.js";

/* ─────────────────────────────────────────────
   SHARED UTIL — avoids repeating this in every controller
───────────────────────────────────────────── */
const getPlaylistTotalSeconds = async (playlistId) => {
  const videos = await PlaylistVideo.find({ playlist: playlistId });
  return {
    videos,
    totalSeconds: videos.reduce((sum, v) => sum + (v.duration || 0), 0),
  };
};

/* ─────────────────────────────────────────────
   SET GOAL
   FIX 1: Broken if/else chain — daily_minutes threw "Invalid goal type"
   FIX 2: targetDays validation — must be positive integer
───────────────────────────────────────────── */
export const setPlaylistGoal = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const { goalType, targetDays, dailyTargetMinutes, targetDate } = req.body;
  const userId = req.user._id;

  if (!goalType) throw new ApiError(400, "Goal type required");

  const { totalSeconds } = await getPlaylistTotalSeconds(playlistId);

  if (totalSeconds === 0) throw new ApiError(400, "Playlist has no videos");

  let totalDays;
  let endDate = new Date();

  // FIX 1: All branches are now proper else-if so only one runs
  if (goalType === "days") {
    const days = Number(targetDays);
    // FIX 2: validate positive integer
    if (!days || days < 1 || !Number.isInteger(days)) {
      throw new ApiError(400, "Target days must be a positive whole number");
    }
    totalDays = days;
    endDate.setDate(endDate.getDate() + days);

  } else if (goalType === "daily_minutes") {
    if (!dailyTargetMinutes || Number(dailyTargetMinutes) < 1) {
      throw new ApiError(400, "Daily minutes required and must be > 0");
    }
    const totalMinutes = totalSeconds / 60;
    totalDays = Math.ceil(totalMinutes / Number(dailyTargetMinutes));
    endDate.setDate(endDate.getDate() + totalDays);

  } else if (goalType === "target_date") {
    if (!targetDate) throw new ApiError(400, "Target date required");
    endDate = new Date(targetDate);
    totalDays = Math.ceil(
      (endDate - new Date()) / (1000 * 60 * 60 * 24)
    );
    if (totalDays <= 0) {
      throw new ApiError(400, "Target date must be in the future");
    }

  } else {
    throw new ApiError(400, "Invalid goal type");
  }

  const goal = await PlaylistGoal.findOneAndUpdate(
    { user: userId, playlist: playlistId },
    {
      goalType,
      targetDays: goalType === "days" ? Number(targetDays) : undefined,
      dailyTargetMinutes: goalType === "daily_minutes" ? Number(dailyTargetMinutes) : undefined,
      startDate: new Date(),
      endDate,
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
        endDate,
      },
    }, "Goal set successfully")
  );
});

/* ─────────────────────────────────────────────
   GET GOAL STATUS
   FIX 3: All DB calls now run in parallel (Promise.all) — ~4x faster
   FIX 4: backlogMinutes sign fixed — positive = ahead, negative = behind
───────────────────────────────────────────── */
export const getGoalStatus = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const userId = req.user._id;
  const todayStr = new Date().toISOString().split("T")[0];

  // FIX 3: run all independent DB queries in parallel
  const [goal, videos, progress, todayRecord, allRecords] = await Promise.all([
    PlaylistGoal.findOne({ user: userId, playlist: playlistId }),
    PlaylistVideo.find({ playlist: playlistId }),
    VideoProgress.find({ playlist: playlistId, user: userId }),
    DailyWatch.findOne({ user: userId, playlist: playlistId, date: todayStr }),
    DailyWatch.find({ user: userId, playlist: playlistId }).sort({ date: -1 }),
  ]);

  if (!goal) return res.json(new ApiResponse(200, null, "No goal set"));

  /* ── Total content ── */
  const totalSeconds = videos.reduce((sum, v) => sum + (v.duration || 0), 0);

  /* ── Watched seconds (respects completed flag) ── */
  let watchedSeconds = 0;
  for (const video of videos) {
    const p = progress.find(
      (pr) => pr.video.toString() === video._id.toString()
    );
    if (!p) continue;
    watchedSeconds += p.completed ? video.duration : (p.watchedSeconds || 0);
  }

  /* ── Total days ── */
  let totalDays;
  if (goal.goalType === "days") {
    totalDays = goal.targetDays;
  } else if (goal.goalType === "daily_minutes") {
    totalDays = Math.ceil((totalSeconds / 60) / goal.dailyTargetMinutes);
  } else {
    totalDays = Math.ceil(
      (new Date(goal.endDate) - new Date(goal.startDate)) / (1000 * 60 * 60 * 24)
    );
  }

  /* ── Time calculations ── */
  const today         = new Date();
  const daysPassed    = Math.max(1, Math.ceil((today - goal.startDate) / (1000 * 60 * 60 * 24)));
  const requiredPerDay = totalSeconds / totalDays;
  const expectedByNow  = requiredPerDay * daysPassed;
  const difference     = watchedSeconds-expectedByNow;

  /* ── Status ── */
  let status;
  const percentDiff = expectedByNow > 0 ? difference/expectedByNow : 0;
  if      (percentDiff >=  0.1) status = "ahead";
  else if (percentDiff >= -0.1) status = "on_track";
  else                          status = "behind";

  /* ── Today data ── */
  const todayWatchSeconds  = todayRecord?.secondsWatched || 0;
  const todayTargetSeconds = requiredPerDay;
  const todayDiffSeconds   = todayWatchSeconds - todayTargetSeconds;

  /* ── Metrics ── */
 const totalWatchedAllDays = allRecords.reduce((sum, r) => sum + r.secondsWatched, 0);
const yourPaceMinutes = Math.round((totalWatchedAllDays / daysPassed) / 60);
  const todayActualMinutes = Math.round(todayWatchSeconds / 60);
  const todayTargetMinutes = Math.ceil(todayTargetSeconds / 60);
  const todayDiffMinutes   = Math.round(todayDiffSeconds / 60);

  // FIX 4: positive = ahead (user watched more than expected), negative = behind
  const backlogMinutes = Math.round((watchedSeconds - expectedByNow) / 60);

  /* ── Burn rate (last 7 days) ── */
  const last7Days   = allRecords.slice(0, 7);
  let burnRatePerDay = 0;
  if (last7Days.length > 0) {
    const total7Seconds = last7Days.reduce((sum, r) => sum + r.secondsWatched, 0);
    burnRatePerDay = total7Seconds / last7Days.length;
  }
  const burnRateMinutes = Math.round(burnRatePerDay / 60);

  /* ── Projection ── */
  let estimatedFinishDate = null;
  if (burnRatePerDay > 0) {
    const remainingSeconds      = Math.max(0, totalSeconds - watchedSeconds);
    const estimatedDaysToFinish = remainingSeconds / burnRatePerDay;
    const finishDate            = new Date();
    finishDate.setDate(finishDate.getDate() + Math.ceil(estimatedDaysToFinish));
    estimatedFinishDate = finishDate;
  }

  return res.json(
    new ApiResponse(200, {
      status,
      todayActualMinutes,
      todayTargetMinutes,
      todayDiffMinutes,
      yourPaceMinutes,
      backlogMinutes,      // positive = ahead, negative = behind
      burnRateMinutes,
      projectedFinishDate: estimatedFinishDate,
      projectedMessage: estimatedFinishDate
        ? `You'll finish on ${estimatedFinishDate.toDateString()}`
        : "Not enough data yet",
    })
  );
});

/* ─────────────────────────────────────────────
   GET STREAK
   FIX 5: Old code broke streak if user hadn't watched today yet
   Now: streak stays alive if last watch was today OR yesterday
───────────────────────────────────────────── */
export const getStreak = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const userId = req.user._id;

  const records = await DailyWatch.find({
    user: userId,
    playlist: playlistId,
  }).sort({ date: -1 });

  if (!records.length) return res.json({ streak: 0 });

  const today     = new Date().toISOString().split("T")[0];
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  const mostRecent = records[0].date;

  // FIX 5: if most recent watch is neither today nor yesterday, streak is broken
  if (mostRecent !== today && mostRecent !== yesterday) {
    return res.json({ streak: 0 });
  }

  let streak    = 0;
  let checkDate = mostRecent;

  for (const record of records) {
    if (record.date === checkDate) {
      streak++;
      const d = new Date(checkDate);
      d.setDate(d.getDate() - 1);
      checkDate = d.toISOString().split("T")[0];
    } else {
      break;
    }
  }

  return res.json({ streak });
});

/* ─────────────────────────────────────────────
   GET PROGRESS CHART
   FIX 6: Old code skipped days with no watch data — chart had gaps
   Now: generates complete date range, fills 0 for missed days
───────────────────────────────────────────── */
export const getProgressChart = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const userId = req.user._id;

  const [goal, { totalSeconds }] = await Promise.all([
    PlaylistGoal.findOne({ user: userId, playlist: playlistId }),
    getPlaylistTotalSeconds(playlistId),
  ]);

  if (!goal) return res.json([]);

  /* ── Total days ── */
  let totalDays;
  if (goal.goalType === "days") {
    totalDays = goal.targetDays;
  } else if (goal.goalType === "daily_minutes") {
    totalDays = Math.ceil((totalSeconds / 60) / goal.dailyTargetMinutes);
  } else {
    totalDays = Math.ceil(
      (new Date(goal.endDate) - new Date(goal.startDate)) / (1000 * 60 * 60 * 24)
    );
  }

  const requiredPerDay = totalSeconds / totalDays;

  /* ── Fetch records ── */
  const records = await DailyWatch.find({
    user: userId,
    playlist: playlistId,
  }).sort({ date: 1 });

  // FIX 6: build a lookup map and generate ALL dates from start → today
  const recordMap = Object.fromEntries(
    records.map((r) => [r.date, r.secondsWatched])
  );

  const startDate = new Date(goal.startDate);
  const today     = new Date();
  const allDates  = [];

  for (let d = new Date(startDate); d <= today; d.setDate(d.getDate() + 1)) {
    allDates.push(d.toISOString().split("T")[0]);
  }

  let cumulativeActual = 0;

  const chartData = allDates.map((date, index) => {
    const actualSeconds = recordMap[date] || 0; // 0 for missed days — no more gaps
    cumulativeActual   += actualSeconds;
    const dayIndex      = index + 1;

    return {
      date,
      actualMinutes:             Math.round(actualSeconds / 60),
      targetMinutes:             Math.round(requiredPerDay / 60),
      cumulativeActualMinutes:   Math.round(cumulativeActual / 60),
      cumulativeExpectedMinutes: Math.round((requiredPerDay * dayIndex) / 60),
      gapMinutes:                Math.round((cumulativeActual - requiredPerDay * dayIndex) / 60),
    };
  });

  return res.json(chartData);
});