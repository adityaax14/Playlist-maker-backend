
import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { updateVideoProgress,getVideoProgress,getPlaylistProgress,markVideoCompleted } from "../controllers/progress.controller.js";
import { setPlaylistGoal,getGoalStatus,getStreak,getProgressChart } from "../controllers/goal.controller.js";


const router=Router();
router.patch("/:playlistId/videos/:videoId",verifyJWT,updateVideoProgress);
router.get("/:playlistId/videos/:videoId",verifyJWT,getVideoProgress);
router.get(
  "/:playlistId",verifyJWT,
  getPlaylistProgress
);
router.patch(
  "/:playlistId/videos/:videoId/complete",
  verifyJWT,
  markVideoCompleted
);
router.post("/:playlistId/goal",verifyJWT, setPlaylistGoal);
router.get("/:playlistId/goal",verifyJWT, getGoalStatus);
router.get("/:playlistId/streak",verifyJWT, getStreak);
router.get("/:playlistId/chart",verifyJWT, getProgressChart);



export default router;
