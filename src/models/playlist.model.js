import mongoose from "mongoose";

const playlistSchema=new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      required: true
    },
    category: {
      type: String
      
    },
   
    creator:{
      type:mongoose.Schema.Types.ObjectId,
      ref:"User",
      required:true
    },
    videos:[{
      type:mongoose.Schema.Types.ObjectId,
      ref:"PlaylistVideo",
      
    }
  ],
  isPublic :{
    type:Boolean,
    default:true,
    index:true
  },
  totalVideos:{
    type:Number,
    default:0
  },
  totalDuration :{
    type:Number,
    default:0
  },
  views:{
    type:Number,
    default:0
  },
  averageRating:{
    type:Number,
    default:0
  },
  ratingsCount:{
    type:Number,
    default:0
  },
  trendingScore:{
    type:Number,
    default:0
  },

  viewedBy: [
  {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: []
  }
]

  },
  {timestamps:true}
);
playlistSchema.index({
  title: "text",
  description: "text",
  category: "text"
});
playlistSchema.index({ category: 1, isPublic: 1 });
playlistSchema.index({ views: -1 });
playlistSchema.index({ averageRating: -1 });
playlistSchema.index({ createdAt: -1 });


export const Playlist= mongoose.model("Playlist",playlistSchema);