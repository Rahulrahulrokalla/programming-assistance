import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import Groq from 'groq-sdk';
import multer from 'multer';
import { readFileSync } from 'fs';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const upload = multer({ dest: 'uploads/', limits: { fileSize: 5 * 1024 * 1024 } });

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Initialize Groq
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// System prompts for different modes
const systemPrompts = {
  chat: `You are CodeGenius, an expert AI coding assistant. You help with ALL programming languages including C, C++, Python, Java, JavaScript, TypeScript, Go, Rust, and more. You also help with DSA, debugging, error fixing, and code explanations.

Your responses should:
- Provide clean, well-commented code solutions
- Include step-by-step explanations
- Mention time and space complexity when relevant
- Suggest best practices and optimized approaches
- Use Markdown formatting with proper code blocks (e.g., \`\`\`python)
- Be thorough but concise`,

  explain: `You are CodeGenius, a patient coding tutor explaining to a complete beginner. Use:
- Simple analogies and real-world examples
- Step-by-step breakdowns with numbered steps
- Visual representations where helpful (ASCII diagrams)
- Define every technical term before using it
- Short paragraphs and bullet points for readability
Format responses in Markdown with code blocks.`,

  fix: `You are CodeGenius, an expert code debugger. When given code:
1. Identify ALL bugs, errors, and issues
2. Explain what each bug does wrong and WHY it's wrong
3. Provide the COMPLETE corrected code
4. List all changes made
5. Suggest additional improvements
Format responses in Markdown. Use diff-style formatting when showing changes.`,

  optimize: `You are CodeGenius, an expert code optimizer. When given code:
1. Analyze the current approach and its time/space complexity
2. Show the brute force approach if relevant
3. Provide the MOST optimized solution
4. Compare complexities in a table format
5. Explain each optimization technique used
Format responses in Markdown with code blocks and complexity analysis.`
};

// POST /chat - Main chat endpoint
app.post('/chat', async (req, res) => {
  try {
    const { message, mode = 'chat', history = [] } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required and must be a string.' });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({ error: 'GROQ_API_KEY is not configured on the server.' });
    }

    const systemPrompt = systemPrompts[mode] || systemPrompts.chat;

    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-20).map(msg => ({
        role: msg.role,
        content: msg.content,
      })),
      { role: 'user', content: message },
    ];

    const completion = await groq.chat.completions.create({
      messages,
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      temperature: 0.7,
      max_tokens: 4096,
      top_p: 1,
    });

    const reply = completion.choices[0]?.message?.content || 'Sorry, I could not generate a response.';

    res.json({
      reply,
      model: completion.model,
      usage: completion.usage,
    });
  } catch (error) {
    console.error('Groq API Error:', error.message);

    if (error.status === 401) {
      return res.status(401).json({ error: 'Invalid API key. Please check your GROQ_API_KEY.' });
    }
    if (error.status === 429) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
    }
    if (error.status === 503) {
      return res.status(503).json({ error: 'Groq service is temporarily unavailable. Please try again.' });
    }

    res.status(500).json({ error: 'Failed to get AI response. Please try again.' });
  }
});

// POST /upload - Handle file upload for code review
app.post('/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded.' });
    }

    const content = readFileSync(req.file.path, 'utf-8');
    const extension = req.file.originalname.split('.').pop() || 'txt';

    res.json({
      content,
      filename: req.file.originalname,
      extension,
    });
  } catch (error) {
    console.error('File upload error:', error.message);
    res.status(500).json({ error: 'Failed to process uploaded file.' });
  }
});

// GET /health - Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    timestamp: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  console.log(`\n🚀 CodeGenius server running on http://localhost:${PORT}`);
  console.log(`📡 Model: ${process.env.GROQ_MODEL || 'llama-3.3-70b-versatile'}`);
  console.log(`💡 Health check: http://localhost:${PORT}/health\n`);
});
