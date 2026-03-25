import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { createPlaylist,getAllPlaylist ,getPlaylistById, explorePlaylists, getTrendingPlaylists, getTopRatedPlaylists, getNewestPlaylists, getMyPlaylists,updatePlaylist,deletePlaylist, importYoutubePlaylist,reorderPlaylistVideos} from "../controllers/playlist.controller.js";
import { deleteVideoFromPlaylist,addVideoToPlaylist,getVideoById} from "../controllers/video.controller.js";


import { deleteRating, getPlaylistReviews, ratePlaylist } from "../controllers/rating.controller.js";
import { getNote,saveNote } from "../controllers/note.controller.js";
import { getGoalStatus, setPlaylistGoal } from "../controllers/goal.controller.js";
import { savePlaylist,removeSavedPlaylist,getSavedPlaylists } from "../controllers/savePlaylist.controller.js";

const router=Router();



router.post("/", verifyJWT, createPlaylist);
router.get("/", verifyJWT, getAllPlaylist);
router.get("/my", verifyJWT, getMyPlaylists);

/* ---------- STATIC ROUTES FIRST ---------- */
router.get("/explore", explorePlaylists);
router.get("/discover/trending", getTrendingPlaylists);
router.get("/discover/top-rated", getTopRatedPlaylists);
router.get("/discover/new", getNewestPlaylists);

router.post("/saved/:playlistId", verifyJWT, savePlaylist);
router.delete("/saved/:playlistId", verifyJWT, removeSavedPlaylist);
router.get("/saved", verifyJWT, getSavedPlaylists);

/* ---------- DYNAMIC ROUTES AFTER ---------- */
router.get("/:playlistId",verifyJWT, getPlaylistById);
router.post("/:playlistId/reorder",verifyJWT,reorderPlaylistVideos);

router.post("/:playlistId/videos", verifyJWT, addVideoToPlaylist);
router.post("/:playlistId/import",verifyJWT,importYoutubePlaylist)
router.patch("/:playlistId", verifyJWT, updatePlaylist);
router.delete("/:playlistId", verifyJWT, deletePlaylist);
router.get("/:playlistId/video/:videoId/note",verifyJWT,getNote);
router.post(
  "/:playlistId/videos/:videoId/note",
  verifyJWT,
  saveNote
);






router.post("/:playlistId/ratings", verifyJWT, ratePlaylist);

router.delete("/:playlistId/rate", verifyJWT, deleteRating);
router.delete("/:playlistId/videos/:videoId", verifyJWT, deleteVideoFromPlaylist);






export default router;