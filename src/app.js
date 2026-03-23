import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

const app = express();

/* ---------------- CORS ---------------- */


app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "https://playlist-maker-frontend-new.vercel.app"
    ],
    credentials: true,
  })
);
/* ---------------- Middlewares ---------------- */
app.use(cookieParser());
app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));

/* ---------------- Rate limit ---------------- */
const exploreLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60
});

app.use("/api/v2/playlists/explore", exploreLimiter);

/* ---------------- Routes ---------------- */
import userRouter from "./routes/user.routes.js";
import playlistRouter from "./routes/playlist.routes.js";
import videoRouter from "./routes/video.routes.js";
import videoProgressRouter from "./routes/progress.routes.js";
import searchRouter from "./routes/search.routes.js";

app.use("/api/v2/users", userRouter);
app.use("/api/v2/playlists", playlistRouter);
app.use("/api/v2/video", videoRouter);
app.use("/api/v2/progress", videoProgressRouter);
app.use("/api/v2/search", searchRouter);

export { app };