import { Router } from "express";
import { searchPlaylists, searchVideos } from "../controllers/Search.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
 
const router = Router();
 
// GET /api/search/playlists?q=dsa&page=1&limit=20&sort=relevance
router.get("/playlists", verifyJWT, searchPlaylists);
 
// GET /api/search/videos?q=flowchart&page=1&limit=20
router.get("/videos", verifyJWT, searchVideos);
 
export default router;