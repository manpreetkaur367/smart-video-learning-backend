const express = require('express');
const router = express.Router();
const { submitVideo, getHistory, getDetail, simulateVideo } = require('../controllers/videoController');
const { getMetadata } = require('../controllers/videoController');

router.post('/submit', submitVideo);
router.post('/simulate', simulateVideo);
// Health endpoint for frontend to detect DB/OpenAI availability
router.get('/health', (req, res) => {
	const ok = {
		dbConnected: !!require('mongoose').connection && require('mongoose').connection.readyState === 1,
		openaiKey: !!process.env.OPENAI_API_KEY
	};
	res.json(ok);
});
router.get('/metadata', getMetadata);
router.get('/history', getHistory);
router.get('/:id', getDetail);

module.exports = router;
