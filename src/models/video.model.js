import mongoose from "mongoose";

const playlistVideoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true
    },
    description: String,
    youtubeVideoId: {
      type: String,
      required: true,
      index: true
    },
    thumbnailUrl:{
      type:String,
      required:true
    },

    duration: {type: Number,
      default:0
    },

    order:{
      type:Number,
      required:true
    },

    playlist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Playlist",
      required: true,
      index:true
    }
  },
  { timestamps: true }
);

export const PlaylistVideo = mongoose.model("PlaylistVideo", playlistVideoSchema);
