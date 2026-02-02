const OpenAI = require('openai');

function fallbackGenerator(cleanedTranscript) {
  // Enhanced deterministic fallback when OpenAI is unavailable
  const sentences = cleanedTranscript.split(/[.!?]\s+/).filter(s => s.trim().length > 10);
  
  // Generate summary from first few sentences
  const summaryCount = Math.min(5, sentences.length);
  const summary = sentences.slice(0, summaryCount).join('. ') + '.';
  
  // Extract key points from evenly distributed sentences
  const keyPoints = [];
  const pointCount = Math.min(10, sentences.length);
  const step = Math.floor(sentences.length / pointCount) || 1;
  
  for (let i = 0; i < pointCount && i * step < sentences.length; i++) {
    const sentence = sentences[i * step];
    if (sentence) {
      // Clean and limit length
      let point = sentence.trim();
      if (point.length > 150) {
        point = point.slice(0, 147) + '...';
      }
      keyPoints.push(point);
    }
  }
  
  // Ensure we have at least 6 key points
  while (keyPoints.length < 6 && keyPoints.length < sentences.length) {
    const sentence = sentences[keyPoints.length];
    if (sentence) {
      keyPoints.push(sentence.slice(0, 150));
    } else {
      break;
    }
  }

  // Create 10 DIVERSE multiple-choice questions based on different parts of content
  const quiz = [];
  
  // Divide transcript into 10 sections for diverse questions
  const sectionSize = Math.ceil(sentences.length / 10);
  
  for (let i = 0; i < 10; i++) {
    const sectionStart = i * sectionSize;
    const sectionEnd = Math.min((i + 1) * sectionSize, sentences.length);
    const sectionSentences = sentences.slice(sectionStart, sectionEnd);
    
    if (sectionSentences.length === 0) {
      // If we run out of content, create a general question
      quiz.push({
        question: `What is a key concept discussed in this content?`,
        choices: [
          'The main topic and its applications',
          'Unrelated historical events',
          'Mathematical equations only',
          'None of the above'
        ],
        answerIndex: 0
      });
      continue;
    }
    
    // Pick a representative sentence from this section
    const mainSentence = sectionSentences[Math.floor(sectionSentences.length / 2)] || sectionSentences[0];
    const firstSentence = sectionSentences[0];
    const lastSentence = sectionSentences[sectionSentences.length - 1];
    
    // Extract key concepts from sentences
    const extractKeyPhrase = (sentence) => {
      const words = sentence.trim().split(/\s+/);
      return words.slice(0, Math.min(8, words.length)).join(' ').replace(/[,;:]$/, '');
    };
    
    const keyPhrase = extractKeyPhrase(mainSentence);
    
    // Create varied question types with content-based choices
    let question, choices, correctIdx;
    
    switch (i % 10) {
      case 0:
        question = `What does the content say about "${keyPhrase.slice(0, 60)}"?`;
        choices = [
          firstSentence.slice(0, 80) + (firstSentence.length > 80 ? '...' : ''),
          'This concept is not discussed in detail',
          'The opposite of what is stated',
          'Only tangentially related topics'
        ];
        correctIdx = 0;
        break;
        
      case 1:
        question = `Which statement is most accurate based on the section about "${keyPhrase.slice(0, 50)}"?`;
        choices = [
          'It is briefly mentioned without details',
          mainSentence.slice(0, 80) + (mainSentence.length > 80 ? '...' : ''),
          'It contradicts the main argument',
          'It is left as an open question'
        ];
        correctIdx = 1;
        break;
        
      case 2:
        question = `According to the content, what is true regarding "${keyPhrase.slice(0, 50)}"?`;
        choices = [
          'No specific information is provided',
          'It is described as outdated',
          firstSentence.slice(0, 80) + (firstSentence.length > 80 ? '...' : ''),
          'Multiple conflicting views are presented'
        ];
        correctIdx = 2;
        break;
        
      case 3:
        const topic = extractKeyPhrase(mainSentence).slice(0, 45);
        question = `What is explained about ${topic}?`;
        choices = [
          lastSentence.slice(0, 80) + (lastSentence.length > 80 ? '...' : ''),
          'Only its historical background',
          'Exclusively its disadvantages',
          'Alternative theories only'
        ];
        correctIdx = 0;
        break;
        
      case 4:
        question = `Which best describes the information presented about "${keyPhrase.slice(0, 50)}"?`;
        choices = [
          'It is mentioned as a future possibility',
          'It is discussed with skepticism',
          'It is presented as a minor detail',
          mainSentence.slice(0, 80) + (mainSentence.length > 80 ? '...' : '')
        ];
        correctIdx = 3;
        break;
        
      case 5:
        question = `What can you conclude from the section on "${keyPhrase.slice(0, 50)}"?`;
        choices = [
          firstSentence.slice(0, 80) + (firstSentence.length > 80 ? '...' : ''),
          'The topic requires external sources',
          'The information is purely speculative',
          'No clear conclusion is provided'
        ];
        correctIdx = 0;
        break;
        
      case 6:
        question = `The content indicates that "${keyPhrase.slice(0, 50)}"...`;
        choices = [
          'is irrelevant to the main discussion',
          'contradicts earlier points made',
          mainSentence.slice(0, 80) + (mainSentence.length > 80 ? '...' : ''),
          'is only mentioned in passing'
        ];
        correctIdx = 2;
        break;
        
      case 7:
        question = `In discussing "${keyPhrase.slice(0, 50)}", what is stated?`;
        choices = [
          'Only potential risks are covered',
          lastSentence.slice(0, 80) + (lastSentence.length > 80 ? '...' : ''),
          'The topic is deferred to later sections',
          'Personal opinions are expressed'
        ];
        correctIdx = 1;
        break;
        
      case 8:
        question = `Which of the following is mentioned regarding "${keyPhrase.slice(0, 50)}"?`;
        choices = [
          'It is presented without supporting evidence',
          'It is compared unfavorably to alternatives',
          'It is marked for further research',
          firstSentence.slice(0, 80) + (firstSentence.length > 80 ? '...' : '')
        ];
        correctIdx = 3;
        break;
        
      case 9:
        question = `What does the content reveal about "${keyPhrase.slice(0, 50)}"?`;
        choices = [
          mainSentence.slice(0, 80) + (mainSentence.length > 80 ? '...' : ''),
          'Only criticisms and limitations',
          'Contradictory viewpoints',
          'Incomplete or missing information'
        ];
        correctIdx = 0;
        break;
    }
    
    quiz.push({
      question: question.replace(/"/g, "'"),
      choices: choices.map(c => c.replace(/"/g, "'")),
      answerIndex: correctIdx
    });
  }

  return { 
    summary, 
    keyPoints, 
    quiz,
    _fallback: true,
    _note: 'Content generated using fallback mode due to OpenAI API unavailability'
  };
}

async function generateLearningPackage(cleanedTranscript) {
  if (!cleanedTranscript) throw new Error('Empty transcript');

  if (!process.env.OPENAI_API_KEY) {
    // In production require the key; for local dev return a deterministic fallback
    if (process.env.NODE_ENV === 'production') {
      throw new Error('OPENAI_API_KEY missing');
    }
    console.log('⚠️  No OPENAI_API_KEY - using fallback generator');
    return fallbackGenerator(cleanedTranscript);
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const prompt = `You are an educational content generator. Given the transcript delimited by <<<TRANSCRIPT>>> and <<<END>>>, produce a JSON object with keys: summary (concise, 4-6 sentences), keyPoints (an array of 6-10 exam-oriented bullet points), quiz (an array of exactly 10 multiple-choice questions). 

IMPORTANT for quiz questions:
- Create 10 DIVERSE questions covering different parts of the transcript
- Use varied question types: comprehension, inference, application, analysis, evaluation
- Each question should test a DIFFERENT concept or section
- Avoid repetitive question stems - use different phrasings
- Question types to include: "What is...", "Why does...", "How can...", "Which statement...", "According to...", "What can be inferred...", "The main purpose...", "Which best describes...", "What is the relationship...", "What conclusion..."

CRITICAL for answer choices:
- Each question must have exactly 4 CONTENT-BASED answer choices
- Choices should be plausible statements or facts about the topic (NOT meta-statements like "needs clarification" or "not mentioned")
- Include 1 correct answer and 3 plausible but incorrect distractors
- Distractors should be based on common misconceptions or similar concepts
- Make choices similar in length and complexity
- Avoid obvious patterns (e.g., "all of the above", "none of the above")
- Base ALL choices strictly on concepts from or related to the transcript

EXAMPLE of GOOD choices:
Question: "What is the primary function of mitochondria?"
Choices: 
  - "Produce ATP through cellular respiration" (CORRECT)
  - "Synthesize proteins from amino acids" (plausible distractor)
  - "Store genetic information in DNA" (plausible distractor)
  - "Break down cellular waste products" (plausible distractor)

EXAMPLE of BAD choices (avoid these):
  - "Correctly described in the content"
  - "Not mentioned in the text"
  - "Requires further context"
  - "Both A and B"

Output only valid JSON with this structure:
{
  "summary": "string",
  "keyPoints": ["string", ...],
  "quiz": [{"question": "string", "choices": ["substantive answer A", "substantive answer B", "substantive answer C", "substantive answer D"], "answerIndex": 0-3}, ...]
}

<<<TRANSCRIPT>>>
${cleanedTranscript}
<<<END>>>`;

  try {
    const resp = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1200,
      temperature: 0.1
    });

    // Some SDKs return slightly different shapes
    const text = resp.choices?.[0]?.message?.content || resp.choices?.[0]?.text;
    try {
      const obj = JSON.parse(text);
      // basic validation
      if (!obj.summary || !Array.isArray(obj.keyPoints) || !Array.isArray(obj.quiz)) {
        throw new Error('Invalid AI output structure');
      }
      return obj;
    } catch (e) {
      throw new Error('Failed to parse AI response: ' + e.message + '\n' + (text || ''));
    }
  } catch (error) {
    // Handle OpenAI API errors (quota exceeded, rate limits, etc.)
    const errorMessage = error.message || '';
    const statusCode = error.status || error.response?.status;
    
    if (statusCode === 429 || errorMessage.includes('quota') || errorMessage.includes('exceeded')) {
      console.error('⚠️  OpenAI quota exceeded - falling back to deterministic generator');
      console.error('   Error:', errorMessage);
      console.error('   Please check your billing at: https://platform.openai.com/settings/organization/billing');
      return fallbackGenerator(cleanedTranscript);
    }
    
    if (statusCode === 401 || errorMessage.includes('Incorrect API key')) {
      console.error('⚠️  OpenAI API key invalid - falling back to deterministic generator');
      return fallbackGenerator(cleanedTranscript);
    }
    
    if (statusCode === 503 || errorMessage.includes('overloaded')) {
      console.error('⚠️  OpenAI service temporarily unavailable - falling back to deterministic generator');
      return fallbackGenerator(cleanedTranscript);
    }
    
    // For other errors, log and fall back as well
    console.error('⚠️  OpenAI API error - falling back to deterministic generator');
    console.error('   Error:', errorMessage);
    return fallbackGenerator(cleanedTranscript);
  }
}

module.exports = { generateLearningPackage };
