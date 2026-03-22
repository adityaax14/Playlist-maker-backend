import mongoose from "mongoose";

const playlistGoalSchema = new mongoose.Schema({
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
  goalType: {
    type: String,
    enum: ["days", "daily_minutes","target_date"],
    required: true
  },
  targetDays: Number,
  dailyTargetMinutes: Number,

  startDate: {
    type: Date,
    default: Date.now
  },

  endDate: Date
}, { timestamps: true });

playlistGoalSchema.index({ user: 1, playlist: 1 }, { unique: true });

export const PlaylistGoal = mongoose.model(
  "PlaylistGoal",
  playlistGoalSchema
);