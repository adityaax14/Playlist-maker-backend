import mongoose from "mongoose";

const videoProgressSchema = new mongoose.Schema(
  {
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
    video: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlaylistVideo",
      required: true
    },
    watchedSeconds: {
      type: Number,
      default: 0
    },
    completed: {
      type: Boolean,
      default: false
    },
    lastAccessedAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);


videoProgressSchema.index(
  { user: 1, playlist: 1, video: 1 },
  { unique: true }
);

export const VideoProgress = mongoose.model(
  "VideoProgress",
  videoProgressSchema
);