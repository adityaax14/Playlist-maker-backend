import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { app } from "./app.js";
import cors from "cors";

app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "https://playlist-maker-frontend-new.vercel.app"
    ],
    credentials: true,
  })
);
(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    app.listen(process.env.PORT, () => {
      console.log("Server runningg");
    });

  } catch (err) {
    console.error(err);
  }
})();