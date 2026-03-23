
// index.js — final clean version
import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import { app } from "./app.js";
// NO cors import here

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    app.listen(process.env.PORT, () => console.log("Server running"));
  } catch (err) {
    console.error(err);
  }
})();