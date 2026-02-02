# Smart Video Learning - Backend

A Node.js + Express backend API for the Smart Video Learning Tool that processes YouTube videos and generates AI-powered learning content.

## Features

- 🎬 YouTube transcript extraction
- 🤖 OpenAI GPT-4 integration for content generation
- 🔄 Intelligent fallback system when OpenAI unavailable
- 💾 MongoDB persistence
- 🎯 RESTful API endpoints
- ⚡ Fast and efficient processing

## Tech Stack

- **Node.js** - Runtime environment
- **Express** - Web framework
- **MongoDB** - Database
- **Mongoose** - ODM
- **OpenAI API** - AI content generation
- **youtube-transcript** - Transcript extraction

## Getting Started

### Prerequisites

- Node.js 16+
- MongoDB (local or Atlas)
- OpenAI API key

### Installation

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env and add your credentials:
# - OPENAI_API_KEY
# - MONGODB_URI
# - YT_API_KEY (optional)

# Start the server
npm start
```

## API Endpoints

### Video Processing

- `POST /api/videos/submit` - Process a video (URL or transcript)
- `POST /api/videos/simulate` - Simulate processing (demo mode)
- `GET /api/videos/health` - Health check
- `GET /api/videos/history` - Get processing history
- `GET /api/videos/metadata?url=` - Get YouTube video metadata
- `GET /api/videos/:id` - Get specific video data

## Environment Variables

```env
PORT=4000
MONGODB_URI=mongodb://localhost:27017/smart-video-learning
OPENAI_API_KEY=sk-your-key-here
YT_API_KEY=your-youtube-api-key (optional)
```

## Project Structure

```
server/
├── src/
│   ├── controllers/    # Route controllers
│   ├── models/         # Mongoose models
│   ├── routes/         # API routes
│   ├── services/       # Business logic
│   └── index.js        # Entry point
└── package.json
```

## AI Generation

The backend uses OpenAI's GPT-4o-mini model to generate:
- Comprehensive summaries
- Key learning points
- Interactive quizzes with diverse question types

When OpenAI is unavailable (quota/auth errors), it falls back to an enhanced deterministic generator that creates quality content from the transcript.

## License

MIT
