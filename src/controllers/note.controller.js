import { Note } from "../models/note.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";

export const getNote=asyncHandler(async(req,res)=>{
    const {playlistId,videoId}= req.params;
    const note= await Note.findOne({
      user:req.user._id,
      playlist:playlistId,
      video:videoId
    });
     return res.json(new ApiResponse(200, note || null));
});

export const saveNote= asyncHandler(async(req,res)=>{
   const { playlistId, videoId } = req.params;
  const { content } = req.body;
  const note= await Note.findOneAndUpdate({
    user:req.user._id,
    playlist:playlistId,
    video:videoId
  },
{
  content
},
{
  upsert:true, new:true
})
});