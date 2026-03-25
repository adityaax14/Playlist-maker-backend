
import mongoose from "mongoose";
import { Playlist } from "../models/playlist.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

import { PlaylistVideo } from "../models/video.model.js";
import { PlaylistRating } from "../models/playlistRating.model.js";
import {fetchPlaylistVideos} from "../utils/youtube.js"
import { VideoProgress } from "../models/videoProgress.model.js";

export const createPlaylist= asyncHandler(async(req,res)=>{
  console.log("USER:", req.user);
  const {title,description,isPublic}=req.body;
  if(!title || !description){
    throw new ApiError(400,"All fields are required")
  }
   const playlist=await Playlist.create({
    title,
    description,
    
     isPublic :isPublic ?? true,
    creator: req.user._id
   })
   return res.status(201).json(new ApiResponse(201,playlist,"Playlist created successfully"));
});

export const getMyPlaylists = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const playlists = await Playlist.find({ creator: userId })
  .populate({path:"videos", select:"thumbnailUrl"})
    .sort({ createdAt: -1 })
    .select(
      "title description isPublic totalVideos totalDuration views averageRating createdAt"
    );
   const totalPlaylists = playlists.length;
const totalViews = playlists.reduce((acc, p) => acc + p.views, 0);

return res.status(200).json(
  new ApiResponse(200, {
    playlists,
    summary: {
      totalPlaylists,
      totalViews
    }
  })
);

  
});


export const getAllPlaylist= asyncHandler(async(req,res)=>{
   const playlists= await Playlist.find({isPublic:true}).populate("creator","username").sort({createdAt:-1});
   return res.status(201).json(new ApiResponse(200,playlists,"playlists fetched successfully"));
});

export const getPlaylistById = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;

  if (!mongoose.isValidObjectId(playlistId)) {
    throw new ApiError(400, "Invalid playlist ID");
  }

  const playlist = await Playlist.findById(playlistId)
    .populate("creator", "username")
    .populate({ path: "videos", options: { sort: { order: 1 } } });

  if (!playlist) {
    throw new ApiError(404, "Playlist not found");
  }

  

  const userId = req.user?._id;

if (!Array.isArray(playlist.viewedBy)) {
  playlist.viewedBy = [];
}

let shouldIncrement = false;

if (userId) {
  // logged in user
  const alreadyViewed = playlist.viewedBy.some(id => id.equals(userId));
  if (!alreadyViewed) {
    playlist.viewedBy.push(userId);
    shouldIncrement = true;
  }
} else {
  // guest user (use IP)
  const ip = req.ip;
  if (!playlist.guestViews) playlist.guestViews = [];

  if (!playlist.guestViews.includes(ip)) {
    playlist.guestViews.push(ip);
    shouldIncrement = true;
  }
}

if (shouldIncrement) {
  playlist.views += 1;
  await playlist.save();
}

  const hours = (Date.now() - playlist.createdAt.getTime()) / (1000 * 60 * 60);
  playlist.trendingScore = playlist.views / (hours + 2);
  await playlist.save();

  return res
    .status(200)
    .json(new ApiResponse(200, playlist, "Playlist fetched successfully"));
});

export const updatePlaylist = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const { title, description, isPublic } = req.body;

  const playlist = await Playlist.findById(playlistId);

  if (!playlist) {
    throw new ApiError(404, "Playlist not found");
  }

  if (playlist.creator.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Unauthorized");
  }

  playlist.title = title ?? playlist.title;
  playlist.description = description ?? playlist.description;
  playlist.isPublic = isPublic ?? playlist.isPublic;

  await playlist.save();

  return res.json(
    new ApiResponse(200, playlist, "Playlist updated")
  );
});

export const deletePlaylist = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;

  const playlist = await Playlist.findById(playlistId);

  if (!playlist) {
    throw new ApiError(404, "Playlist not found");
  }

  if (playlist.creator.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Unauthorized");
  }

  await playlist.deleteOne();

  return res.json(
    new ApiResponse(200, null, "Playlist deleted")
  );
});


export const getPlaylistProgress=asyncHandler(async(req,res)=>{
    const {playlistId}=req.params;
    const userId=req.user._id;
    const progress= await LessonProgress.findOne({
      course:playlistId,
      user:userId
    });
     return res.json(
    new ApiResponse(200, progress || null)
  );
});


export const reorderPlaylistVideos= asyncHandler(async(req,res)=>{
  const {playlistId}=req.params;
  const {videoOrder}=req.body;
  const playlist= await Playlist.findById(playlistId);
   if (!playlist) {
    throw new ApiError(404, "Playlist not found");
  }

  if (playlist.creator.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Only creator can reorder videos");
  }
  const bulkOps= videoOrder.map(item=>({
    updateOne:{
      filter:{_id:item.videoId, playlist:playlistId},
      update:{$set :{order :item.order}}
    }
  }));

  await PlaylistVideo.bulkWrite(bulkOps);

  return res.json(new ApiResponse(200,null,"Playlist reordered sucessfully"));
});


export const explorePlaylists= asyncHandler(async(req,res)=>{
   let {
    search,
    category,
    sort="createdAt",
    page=1,
    limit=10
   }=req.query;
   page=Number(page);
   
   const query= {isPublic:true};
   
   if(category){
    query.category=category;
   }
   const baseSortOptions = {
  views: { views: -1 },
  rating: { averageRating: -1 },
  newest: { createdAt: -1 },
  videos: { totalVideos: -1 },
  trending:{trendingScore:-1}
};

let sortStage = baseSortOptions[sort] || baseSortOptions.newest;

let projection = {};

if (search) {
  query.$text = { $search: search };
  projection = { score: { $meta: "textScore" } };
  sortStage = { score: { $meta: "textScore" } };
}

   const totalResults= await Playlist.countDocuments(query);
   const playlists=await Playlist.find(query,projection)
   .populate("creator", "username")
   .populate({
     path: "videos",
     select: "thumbnailUrl youtubeVideoId",
     options: { limit: 1 }
   })
   .sort(sortStage)
   .skip((page-1)*limit)
   .limit(limit);

   const totalPages=Math.ceil(totalResults/limit);

   return res.json(
    new ApiResponse(200,{
      playlists,
      pagination:{
        totalResults,
        totalPages,
        currentPage:page,
        hasNext:page<totalPages,
        hasPrev:page>1
      }
    })
   )
});

export const getTrendingPlaylists = asyncHandler(async (req, res) => {
  const playlists = await Playlist.aggregate([
    { $match: { isPublic: true } },

    // count videos from array
    {
      $addFields: {
        totalVideos: { $size: "$videos" }
      }
    },

    // remove empty playlists
    {
      $match: {
        totalVideos: { $gt: 0 }
      }
    },

    // trending score
    {
      $addFields: {
        trendingScore: {
          $add: [
            { $multiply: ["$views", 0.4] },
            { $multiply: ["$averageRating", 20] },
            { $multiply: ["$ratingsCount", 2] }
          ]
        }
      }
    },

    { $sort: { trendingScore: -1 } },
    

    // get first video id
    {
      $addFields: {
        firstVideoId: { $arrayElemAt: ["$videos", 0] }
      }
    },

    // populate first video
    {
      $lookup: {
        from: "playlistvideos",
        localField: "firstVideoId",
        foreignField: "_id",
        as: "videos"
      }
    },

    // populate creator
    {
      $lookup: {
        from: "users",
        localField: "creator",
        foreignField: "_id",
        as: "creator"
      }
    },

    {
      $unwind: {
        path: "$creator",
        preserveNullAndEmptyArrays: true
      }
    }
  ]);

  return res.json(new ApiResponse(200, playlists));
});
export const getTopRatedPlaylists = asyncHandler(async (req, res) => {
  const playlists = await Playlist.find({
    isPublic: true,
    videos: { $exists: true, $not: { $size: 0 } }
  })
    .sort({ averageRating: -1, ratingsCount: -1 })
    
    .populate("creator", "username")
    .populate({
      path: "videos",
      select: "thumbnailUrl youtubeVideoId"
    });

  return res.json(new ApiResponse(200, playlists));
});

export const getNewestPlaylists = asyncHandler(async (req, res) => {
  const playlists = await Playlist.find({
    isPublic: true,
    videos: { $exists: true, $not: { $size: 0 } }
  })
    .sort({ createdAt: -1 })
    
    .populate("creator", "username")
    .populate({
      path: "videos",
      select: "thumbnailUrl youtubeVideoId"
    });

  return res.json(new ApiResponse(200, playlists));
});
export const importYoutubePlaylist = asyncHandler(async (req, res) => {
  const { playlistId } = req.params;
  const { youtubePlaylistId } = req.body;

  if (!youtubePlaylistId) {
    throw new ApiError(400, "Youtube playlist Id required");
  }

  const playlist = await Playlist.findById(playlistId);
  if (!playlist) throw new ApiError(404, "Playlist not found");

  if (playlist.creator.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Not authorized");
  }

  const videos = await fetchPlaylistVideos(youtubePlaylistId);
 

  let order = playlist.totalVideos + 1;
  let totalDuration = playlist.totalDuration;
  let insertedCount = 0;

  for (const vid of videos) {
    const exists = await PlaylistVideo.findOne({
      playlist: playlistId,
      youtubeVideoId: vid.youtubeVideoId
    });

    if (exists) continue;

    const newVideo = await PlaylistVideo.create({
      title: vid.title,
      youtubeVideoId: vid.youtubeVideoId,
      thumbnailUrl: vid.thumbnail,
      duration: vid.duration,
      order,
      playlist: playlistId
    });

    playlist.videos.push(newVideo._id);
    totalDuration += vid.duration || 0;
    order++;
    insertedCount++;
  }

  // update totals AFTER loop
  playlist.totalVideos = order - 1;
  playlist.totalDuration = totalDuration;
  await playlist.save();

  console.log("Inserted videos:", insertedCount);

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Playlist imported"));
});