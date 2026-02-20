import axios from "axios";



export const fetchYoutubeMetadata = async (videoId) => {
  const apiKey = process.env.YOUTUBE_API_KEY;

  const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${videoId}&key=${apiKey}`;

  const response = await axios.get(url);

  if (!response.data.items.length) {
    throw new Error("Invalid YouTube Video ID");
  }

  const video = response.data.items[0];

  return {
    title: video.snippet.title,
    thumbnail: video.snippet.thumbnails.high.url,
    duration: convertISOToSeconds(video.contentDetails.duration)
  };
};

const convertISOToSeconds = (isoDuration) => {
  const match = isoDuration.match(/PT(\d+H)?(\d+M)?(\d+S)?/);

  const hours = parseInt(match[1]) || 0;
  const minutes = parseInt(match[2]) || 0;
  const seconds = parseInt(match[3]) || 0;

  return hours * 3600 + minutes * 60 + seconds;
};

export const fetchPlaylistVideos = async (playlistId) => {
  const API_KEY = process.env.YOUTUBE_API_KEY;
  let nextPageToken = "";
  const videos = [];
  const videoIds = [];

  // STEP 1: Fetch all playlist items
  do {
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${playlistId}&key=${API_KEY}&pageToken=${nextPageToken}`;

    const res = await fetch(url);
    const data = await res.json();

    for (const item of data.items) {
      const videoId = item.snippet.resourceId.videoId;

      videos.push({
        youtubeVideoId: videoId,
        title: item.snippet.title,
        thumbnail: item.snippet.thumbnails.high.url,
        duration: 0 // temporary
      });

      videoIds.push(videoId);
    }

    nextPageToken = data.nextPageToken || "";
  } while (nextPageToken);

  // STEP 2: Fetch durations in batches of 50
  const durationMap = {};

  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50).join(",");

    const url = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${batch}&key=${API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();

    for (const item of data.items) {
      durationMap[item.id] = item.contentDetails.duration;
    }
  }

  // STEP 3: Convert ISO duration to seconds
 
  // STEP 4: Attach durations to videos
  for (const video of videos) {
    const iso = durationMap[video.youtubeVideoId];
    if (iso) {
      video.duration = convertISOToSeconds(iso);
    }
  }

  console.log("Total fetched:", videos.length);
  return videos;
};