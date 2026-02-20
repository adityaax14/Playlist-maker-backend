import mongoose from "mongoose";

const playlistRatingSchema=new mongoose.Schema({
  user:{
    type:mongoose.Schema.Types.ObjectId,
    ref:"User",
    required:true
  },
  playlist:{
    type:mongoose.Schema.Types.ObjectId,
    ref:"Playlist",
    required:true
  },
  rating:{
    type:Number,
    min:1,
    max:5,
    required:true
  },
  review:{
    type:String,
    maxlength:500
  }
},{timestamps:true});

playlistRatingSchema.index({ user: 1, playlist: 1 }, { unique: true });

export const PlaylistRating =
  mongoose.model("PlaylistRating", playlistRatingSchema);