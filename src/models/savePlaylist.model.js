import mongoose from "mongoose";

const savedPlaylistSchema= new mongoose.Schema(
  {
    user:{
       type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    playlist:{
      type:mongoose.Schema.Types.ObjectId,
      ref: "Playlist",
      required:true
    }
  },

    {timestamps:true}
  
);

export const SavedPlaylist = mongoose.model(
  "SavedPlaylist",
  savedPlaylistSchema
);