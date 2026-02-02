const axios = require('axios');

function extractVideoId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) return u.searchParams.get('v');
    if (u.hostname === 'youtu.be') return u.pathname.slice(1);
  } catch (e) {
    return null;
  }
  return null;
}

async function fetchMetadata(url) {
  const videoId = extractVideoId(url);
  if (!videoId) throw new Error('Invalid YouTube URL');
  const apiKey = process.env.YT_API_KEY;
  if (!apiKey) throw new Error('YT_API_KEY not configured');

  const endpoint = `https://www.googleapis.com/youtube/v3/videos`;
  const params = {
    part: 'snippet,contentDetails,statistics',
    id: videoId,
    key: apiKey,
  };

  const resp = await axios.get(endpoint, { params, timeout: 10000 });
  const item = resp.data && resp.data.items && resp.data.items[0];
  if (!item) throw new Error('Video not found or API quota exceeded');

  const { snippet = {}, contentDetails = {}, statistics = {} } = item;

  // Simple ISO 8601 duration to seconds parser
  function parseDuration(iso) {
    if (!iso) return null;
    const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return null;
    const h = parseInt(match[1] || 0, 10);
    const m = parseInt(match[2] || 0, 10);
    const s = parseInt(match[3] || 0, 10);
    return h * 3600 + m * 60 + s;
  }

  return {
    videoId,
    title: snippet.title,
    description: snippet.description,
    channelTitle: snippet.channelTitle,
    publishedAt: snippet.publishedAt,
    thumbnails: snippet.thumbnails,
    duration: parseDuration(contentDetails.duration),
    definition: contentDetails.definition,
    viewCount: statistics.viewCount ? Number(statistics.viewCount) : null,
    likeCount: statistics.likeCount ? Number(statistics.likeCount) : null,
    commentCount: statistics.commentCount ? Number(statistics.commentCount) : null,
  };
}

module.exports = { fetchMetadata };
