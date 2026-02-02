const mongoose = require('mongoose');

const QuizQuestionSchema = new mongoose.Schema({
  question: String,
  choices: [String],
  answerIndex: Number
});

const VideoLearningSchema = new mongoose.Schema({
  url: { type: String, required: true },
  title: { type: String, index: true },
  transcript: { type: String },
  cleanedTranscript: { type: String },
  // summary stored as sanitized HTML (small size)
  summary: { type: String },
  keyPoints: [{ type: String }],
  quiz: { type: [QuizQuestionSchema], default: [] },
  createdAt: { type: Date, default: Date.now }
});

// text index for searching summaries and key points
VideoLearningSchema.index({ title: 'text', summary: 'text', keyPoints: 'text' });

module.exports = mongoose.model('VideoLearning', VideoLearningSchema);
