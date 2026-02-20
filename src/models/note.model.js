import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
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
    content: {
      type: String,
      default: ""
    }
  },
  { timestamps: true }
);

noteSchema.index({ user: 1, playlist: 1, video: 1 }, { unique: true });

export const Note = mongoose.model("Note", noteSchema);