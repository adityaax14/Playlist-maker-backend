import mongoose from "mongoose";
import { Playlist } from "../models/playlist.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

import { PlaylistVideo } from "../models/video.model.js";
import { PlaylistRating } from "../models/playlistRating.model.js";

export const ratePlaylist= asyncHandler(async(req,res)=>{
   const {playlistId}= req.params;
   const {rating,review}= req.body;
   if(rating<1 || rating>5){
    throw new ApiError(400, "Rating must be between 1 and 5");

   }
   await PlaylistRating.findOneAndUpdate(
    {user:req.user._id, playlist:playlistId},
    {rating,review},
    {upsert:true, new :true}
   );
   const ratings = await PlaylistRating.aggregate([
  { $match: { playlist: new mongoose.Types.ObjectId(playlistId) } },
  {
    $group: {
      _id: null,
      avg: { $avg: "$rating" },
      count: { $sum: 1 }
    }
  }
]);
  await Playlist.findByIdAndUpdate(playlistId,{
    averageRating: ratings[0]?.avg || 0,
    ratingsCount: ratings[0].count || 0
  });

  return res.json(new ApiResponse(200, null, "Rting submitted sucessfully"));
});

export const getPlaylistReviews = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;

  const reviews = await PlaylistRating.find({
    playlist: playlistId
  })
    .populate("user", "username")
    .sort({ createdAt: -1 });

  return res.json(
    new ApiResponse(200, reviews)
  );
});

export const deleteRating= asyncHandler(async(req,res)=>{
   const {playlistId}=req.params;
   await PlaylistRating.deleteOne({
    user:req.user_id,
    playlist:playlistId
   });
   const stats= await PlaylistRating.aggregate([
    { $match: {playlist: new mongoose.Types.ObjectId(playlistId)}},
    {
      $group:{
        _id:null,
        avg:{$avg :"$rating"},
        count: {$sum:1}
      }
    }
  
   ]);

   await Playlist.findByIdAndUpdate(playlistId,
    {
      averageRating:stats[0].avg || 0,
      ratingsCount: stats[0]?.count || 0
    }
   );
   return res.json(
    new ApiResponse(200,null,"Rating removed")
   );
});