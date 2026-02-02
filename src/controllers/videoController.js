const VideoLearning = require('../models/VideoLearning');
const mongoose = require('mongoose');
const { fetchTranscript, cleanTranscript } = require('../services/transcriptService');
console.log('videoController imports:', { fetchTranscript: typeof fetchTranscript, cleanTranscript: typeof cleanTranscript });
const { generateLearningPackage } = require('../services/aiService');

async function submitVideo(req, res, next) {
  try {
    const { url, title, transcript: directTranscript } = req.body;
    
    // Allow either URL or direct transcript (or both)
    if (!url && !directTranscript) {
      return res.status(400).json({ error: 'Either url or transcript is required' });
    }

    let transcript;
    let cleaned;

    // If user provided transcript directly, use it (even if URL is also provided)
    if (directTranscript) {
      console.log('Using provided transcript (bypassing YouTube extraction)');
      transcript = directTranscript;
      cleaned = cleanTranscript(transcript);
      if (!cleaned || cleaned.length < 20) {
        return res.status(400).json({ error: 'Transcript is too short or empty' });
      }
    } else {
      // Fetch transcript from YouTube URL
      try {
        transcript = await fetchTranscript(url);
      } catch (e) {
        // Log detailed error information for debugging
        console.error('Transcript fetch error:', e && e.message ? e.message : e);
        if (e && e.details) console.error('Transcript attempts:', JSON.stringify(e.details));
        // Return structured error to frontend so it can show a friendly message
        const payload = { error: e.message || 'Transcript not available', code: e.code || 'NO_TRANSCRIPT' };
        if (e.details) payload.details = e.details;

        // Optional: if configured (default ON), return a simulated package when transcript extraction fails
        const simulateOnFail = process.env.ENABLE_SIMULATE_ON_FAIL === 'false' ? false : true;
        if (e.code === 'NO_TRANSCRIPT' && simulateOnFail) {
          console.warn('Transcript failed; falling back to simulated package because ENABLE_SIMULATE_ON_FAIL=true');
          try {
            const pkg = generateSimulatedPackage(url, title);
            if (mongoose.connection.readyState === 1) {
              const doc = new VideoLearning(pkg);
              await doc.save();
              return res.json(doc);
            }
            return res.json(pkg);
          } catch (err2) {
            console.error('Simulate-on-fail error', err2 && err2.message);
            return res.status(500).json({ error: 'Failed to generate simulated fallback' });
          }
        }

        return res.status(400).json(payload);
      }
      cleaned = cleanTranscript(transcript);
      if (!cleaned || cleaned.length < 20) {
        console.error('Cleaned transcript empty or too short');
        return res.status(400).json({ error: 'Transcript empty or not available' });
      }
    }

    // Generate AI content
    const ai = await generateLearningPackage(cleaned);

    // If DB is connected, save; otherwise return the result but do not persist
    if (mongoose.connection.readyState === 1) {
      const record = new VideoLearning({ url: url || 'direct-transcript', title });
      record.transcript = transcript;
      record.cleanedTranscript = cleaned;
      record.summary = ai.summary;
      record.keyPoints = ai.keyPoints;
      record.quiz = ai.quiz;
      await record.save();
      res.json({ id: record._id, summary: record.summary, keyPoints: record.keyPoints, quiz: record.quiz });
    } else {
      // DB not connected - return generated content without persisting
      res.json({ id: null, summary: ai.summary, keyPoints: ai.keyPoints, quiz: ai.quiz, _warning: 'DB not connected - results not saved' });
    }
  } catch (err) {
    next(err);
  }
}

async function getHistory(req, res, next) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ message: 'DB not connected', list: [] });
    }
    const list = await VideoLearning.find().sort({ createdAt: -1 }).limit(50).lean();
    res.json(list);
  } catch (err) {
    next(err);
  }
}

async function getDetail(req, res, next) {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: 'DB not connected' });
    }
    const item = await VideoLearning.findById(id).lean();
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
}

module.exports = { submitVideo, getHistory, getDetail };

async function simulateVideo(req, res, next) {
  try {
    const { url, title } = req.body;
    // prefer sample JSON file if available
    let pkg = null;
    try {
      const sample = require('../sample/sampleData.json');
      pkg = { ...sample, url: url || sample.url, title: title || sample.title };
    } catch (e) {
      const sampleTranscript = `This is a simulated transcript for ${title || url}. The speaker introduces the topic, outlines key concepts, provides examples, and summarizes practice steps.`;
      const cleaned = cleanTranscript(sampleTranscript);
      const summary = `This simulated video covers the main ideas, explaining the core concept, the primary workflow, and practical examples. It highlights pitfalls, best practices, and steps for further practice so learners can quickly internalize the topic.`;
      const keyPoints = [
        'Core concept and its definition',
        'Primary mechanism and workflow',
        'Key illustrative example',
        'Common pitfalls to avoid',
        'Best practices and tips',
        'Performance considerations',
        'Recommended next steps for practice'
      ];
      const quiz = [];
      for (let i = 1; i <= 10; i++) {
        quiz.push({ question: `Simulated question ${i}: what is the main point?`, choices: ['A','B','C','D'], answerIndex: (i-1)%4 });
      }
      pkg = { url, title, transcript: sampleTranscript, cleanedTranscript: cleaned, summary, keyPoints, quiz };
    }
    try {
      if (mongoose.connection.readyState === 1) {
        const doc = new VideoLearning(pkg);
        await doc.save();
        return res.json(doc);
      }
    } catch (e) {
      // ignore DB save errors for simulation
    }
    res.json(pkg);
  } catch (err) { next(err); }
}

module.exports = { submitVideo, getHistory, getDetail, simulateVideo };

// Fetch lightweight YouTube metadata using Google Data API
const { fetchMetadata } = require('../services/youtubeService');

async function getMetadata(req, res, next) {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: 'url query param required' });
    try {
      const meta = await fetchMetadata(url);
      res.json(meta);
    } catch (e) {
      res.status(502).json({ error: e.message });
    }
  } catch (err) { next(err) }
}

module.exports.getMetadata = getMetadata;

// helper to create a simulated package (used by simulate endpoint and optional fallback)
function generateSimulatedPackage(url, title) {
  const sampleTranscript = `This is a simulated transcript for ${title || url}. The speaker introduces the topic, outlines key concepts, provides examples, and summarizes practice steps.`;
  const cleaned = cleanTranscript(sampleTranscript);
  const summary = `This simulated video covers the main ideas, explaining the core concept, the primary workflow, and practical examples. It highlights pitfalls, best practices, and steps for further practice so learners can quickly internalize the topic.`;
  const keyPoints = [
    'Core concept and its definition',
    'Primary mechanism and workflow',
    'Key illustrative example',
    'Common pitfalls to avoid',
    'Best practices and tips',
    'Performance considerations',
    'Recommended next steps for practice'
  ];
  const quiz = [];
  for (let i = 1; i <= 10; i++) {
    quiz.push({ question: `Simulated question ${i}: what is the main point?`, choices: ['A','B','C','D'], answerIndex: (i-1)%4 });
  }
  return { url, title, transcript: sampleTranscript, cleanedTranscript: cleaned, summary, keyPoints, quiz };
}
