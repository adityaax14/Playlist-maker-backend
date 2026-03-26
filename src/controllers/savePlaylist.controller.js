import { SavedPlaylist } from "../models/savePlaylist.model.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const savePlaylist= asyncHandler(async (req,res)=>{
   const {playlistId}=req.params
   const userId=req.user._id
   const exists= await SavedPlaylist.findOne({
    user:userId,
    playlist:playlistId
   })
   if(exists){
    return res.json(new ApiResponse(200,null,"Already saved"))
   }
   await SavedPlaylist.create({
    user:userId,
    playlist:playlistId
   })

   res.json(
    new ApiResponse(200,null,"Playlist saved")
  )
});

export const removeSavedPlaylist = asyncHandler(async(req,res)=>{
  const {playlistId} = req.params
  const userId = req.user._id

  await SavedPlaylist.findOneAndDelete({
    user:userId,
    playlist:playlistId
  })

  res.json(
    new ApiResponse(200,null,"Removed from saved")
  )
});

export const getSavedPlaylists = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const saved = await SavedPlaylist.find({ user: userId })
    .populate({
      path: "playlist",
      populate: [
        { path: "creator", select: "username" },
        { path: "videos",  select: "thumbnailUrl youtubeVideoId duration" }
      ]
    });

  const validPlaylists = saved
    .map(s => s.playlist)
    .filter(Boolean); // ✅ removes nulls (deleted playlists still in saved list)

  res.json(new ApiResponse(200, validPlaylists));
});