import mongoose from "mongoose";

const dailyWatchSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  playlist: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Playlist",
    required: true
  },
  date: {
    type: String, // format: YYYY-MM-DD
    required: true
  },
  secondsWatched: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

dailyWatchSchema.index(
  { user: 1, playlist: 1, date: 1 },
  { unique: true }
);

export const DailyWatch = mongoose.model(
  "DailyWatch",
  dailyWatchSchema
);