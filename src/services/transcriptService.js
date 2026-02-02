let YouTubeTranscript = null;
try {
  // prefer the newer youtube-transcript-api package when available
  YouTubeTranscript = require('youtube-transcript-api');
} catch (e) {
  try {
    const _yt = require('youtube-transcript');
    YouTubeTranscript = _yt.YoutubeTranscript || _yt.YouTubeTranscript || _yt;
  } catch (e2) {
    // no transcript package available
    YouTubeTranscript = null;
  }
}
const ytdl = require('ytdl-core');
const axios = require('axios');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const FormData = require('form-data');

class TranscriptError extends Error {
  constructor(message, code, details) {
    super(message);
    this.name = 'TranscriptError';
    this.code = code;
    this.details = details;
  }
}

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

async function fetchTranscript(url) {
  const videoId = extractVideoId(url);
  if (!videoId) throw new TranscriptError('Invalid YouTube URL', 'INVALID_URL', { url });

  const attempts = [];

  // 1) Try youtube-transcript-api / youtube-transcript (package may vary)
  if (YouTubeTranscript) {
    try {
      attempts.push({ method: 'youtube-transcript-api', note: 'attempting' });
      // some packages return array of { text } while others return plain text
      const maybe = await YouTubeTranscript.fetchTranscript(videoId);
      if (!maybe) {
        attempts.push({ method: 'youtube-transcript-api', error: 'no result' });
      } else if (Array.isArray(maybe)) {
        const full = maybe.map(p => p.text || p).join(' ');
        if (full && full.length > 20) return full;
        attempts.push({ method: 'youtube-transcript-api', error: 'empty parts' });
      } else if (typeof maybe === 'string') {
        if (maybe.length > 20) return maybe;
        attempts.push({ method: 'youtube-transcript-api', error: 'string too short' });
      } else {
        attempts.push({ method: 'youtube-transcript-api', error: 'unknown result shape' });
      }
    } catch (err) {
      attempts.push({ method: 'youtube-transcript-api', error: err && err.message });
    }
  } else {
    attempts.push({ method: 'youtube-transcript-api', error: 'package not installed' });
  }

  // 2) Try ytdl-core to read caption tracks and fetch captions directly
  try {
  attempts.push({ method: 'ytdl-core.getInfo', note: 'attempting' });
  // use the full URL for ytdl.getInfo to avoid extraction issues
  const info = await ytdl.getInfo(url);
    const pr = info.player_response || {};
    // detect playability / restriction issues
    const playability = pr.playabilityStatus || pr.playabilityStatus;
    if (playability && playability.status && playability.status !== 'OK') {
      attempts.push({ method: 'ytdl-core', playability });
      throw new TranscriptError('Video restricted or unavailable', 'PLAYBACK_RESTRICTED', { videoId, playability });
    }
    const captionTracks = pr.captions && pr.captions.playerCaptionsTracklistRenderer && pr.captions.playerCaptionsTracklistRenderer.captionTracks;
    if (!captionTracks || !captionTracks.length) {
      attempts.push({ method: 'ytdl-core', error: 'no captionTracks' });
    } else {
      // Prefer English variants and prefer auto-generated captions (kind: 'asr')
      const preferredLangs = ['en', 'en-US', 'en-GB'];
      let chosen = captionTracks.find(t => preferredLangs.includes(t.languageCode) && t.kind === 'asr')
                || captionTracks.find(t => preferredLangs.includes(t.languageCode))
                || captionTracks.find(t => t.kind === 'asr')
                || captionTracks[0];
      attempts.push({ method: 'ytdl-core', chosen: { language: chosen.languageCode, name: chosen.name, kind: chosen.kind } });

      let urlFetch = chosen.baseUrl;
      if (!/fmt=/.test(urlFetch)) urlFetch += (urlFetch.includes('?') ? '&' : '?') + 'fmt=srv3';

      const resp = await axios.get(urlFetch, { timeout: 15000 });
      let data = String(resp.data || '');
      // Remove tags and entities
      data = data.replace(/<[^>]+>/g, ' ');
      data = data.replace(/&nbsp;|&#160;/g, ' ')
                 .replace(/&amp;/g, '&')
                 .replace(/&lt;/g, '<')
                 .replace(/&gt;/g, '>')
                 .replace(/&quot;/g, '"')
                 .replace(/&apos;/g, "'");
      data = data.replace(/\s+/g, ' ').trim();
      if (data && data.length > 30) return data;
      attempts.push({ method: 'ytdl-core', error: 'fetched captions too short' });
    }
  } catch (err) {
    // capture ytdl-core extraction errors for debugging
    attempts.push({ method: 'ytdl-core', error: err && err.message });
    console.error('ytdl-core error when fetching info for', videoId, err && err.message);
  }

  // 3) All methods failed — return structured error including attempts log
  // 4) Optional: audio fallback using OpenAI/Whisper if enabled
  try {
    if (process.env.ENABLE_AUDIO_TRANSCRIBE === 'true' && process.env.OPENAI_API_KEY) {
      attempts.push({ method: 'audio-fallback', note: 'attempting' });
      const tmp = os.tmpdir();
      const audioFile = path.join(tmp, `${videoId}-${Date.now()}.mp3`);
      const wavFile = path.join(tmp, `${videoId}-${Date.now()}.wav`);

      // Download audio with ytdl (stream to file)
      await new Promise((resolve, reject) => {
        const stream = ytdl(videoId, { quality: 'highestaudio' })
          .pipe(fs.createWriteStream(audioFile));
        let settled = false;
        stream.on('finish', () => { settled = true; resolve(); });
        stream.on('error', (err) => { if (!settled) { settled = true; reject(err); } });
        // safety timeout for download
        setTimeout(() => { if (!settled) { settled = true; reject(new Error('audio download timeout')); } }, 120000);
      });

      // Convert to wav with ffmpeg
      const ffmpegPath = process.env.FFMPEG_PATH || 'ffmpeg';
      await new Promise((resolve, reject) => {
        const args = ['-y', '-i', audioFile, '-ac', '1', '-ar', '16000', wavFile];
        const proc = cp.spawn(ffmpegPath, args);
        let stderr = '';
        proc.stderr.on('data', d => stderr += d.toString());
        proc.on('close', code => {
          if (code === 0) return resolve();
          reject(new Error('ffmpeg failed: ' + stderr));
        });
        proc.on('error', err => reject(err));
        // safety timeout
        setTimeout(() => proc.kill('SIGKILL'), 120000);
      });

      // Call OpenAI speech-to-text (whisper-1)
      const form = new FormData();
      form.append('file', fs.createReadStream(wavFile));
      form.append('model', 'whisper-1');

      const resp = await axios.post('https://api.openai.com/v1/audio/transcriptions', form, {
        headers: { ...form.getHeaders(), Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        timeout: 120000
      });

      const text = resp.data && (resp.data.text || resp.data.transcript || resp.data); // adapt to response shapes
      if (text && String(text).trim().length > 30) {
        // cleanup temp files
        try { fs.unlinkSync(audioFile); } catch (e) {}
        try { fs.unlinkSync(wavFile); } catch (e) {}
        return String(text).trim();
      }
      attempts.push({ method: 'audio-fallback', error: 'transcription empty' });
      try { fs.unlinkSync(audioFile); } catch (e) {}
      try { fs.unlinkSync(wavFile); } catch (e) {}
    }
  } catch (err) {
    attempts.push({ method: 'audio-fallback', error: err && err.message });
  }

  throw new TranscriptError('Transcript not available for this video', 'NO_TRANSCRIPT', { videoId, attempts });
}

function cleanTranscript(text) {
  if (!text) return '';
  let t = text;
  // Remove URLs
  t = t.replace(/https?:\/\/\S+/g, '');
  // Remove speaker labels like [Music], (laughs)
  t = t.replace(/\[.*?\]|\(.*?\)/g, '');
  // Normalize whitespace
  t = t.replace(/\s+/g, ' ').trim();
  // Remove filler words (simple approach)
  const fillers = ['you know', 'um', 'uh', 'like', 'so', 'right', 'i mean', 'okay'];
  const re = new RegExp('\\b(' + fillers.join('|') + ')\\b', 'gi');
  t = t.replace(re, '');
  // Remove repeated short tokens (naive dedupe)
  t = t.replace(/(\b\w+\b)(?:\s+\1\b)+/gi, '$1');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

module.exports = { fetchTranscript, cleanTranscript };
