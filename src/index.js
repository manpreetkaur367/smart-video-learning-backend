require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const videoRoutes = require('./routes/videoRoutes');

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || '*' }));

// Routes
app.use('/api/videos', videoRoutes);

// Simple request logger to help debug 404s / routing
app.use((req, res, next) => {
  console.log(new Date().toISOString(), req.method, req.originalUrl);
  next();
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

const PORT = process.env.PORT || 4000;

// Start listening immediately so front-end can be tested even when DB is not available.
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// Connect to MongoDB in background (non-blocking). If connection fails we'll log it but keep service running.
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart-video-learning'
mongoose
  .connect(mongoUri, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('Connected to MongoDB'))
  .catch((err) => console.error('MongoDB connection error', err));
