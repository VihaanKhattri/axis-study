import express from "express";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK with User-Agent for tracking
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Helper to get Gemini client dynamically if provided, or fall back to env key
function getAiClient(req: any) {
  const clientKey = req.headers['x-gemini-api-key'] || req.body?.apiKey;
  const key = (clientKey && clientKey !== 'YOUR_GEMINI_API_KEY') ? clientKey : process.env.GEMINI_API_KEY;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// Helper to get the model dynamically if provided, or fall back to default
function getModelName(req: any) {
  const clientModel = req.headers['x-gemini-model'] || req.body?.model;
  return (clientModel && clientModel !== 'YOUR_GEMINI_MODEL' && clientModel !== 'YOUR_GEMINI_MODEL' && clientModel !== '') ? clientModel : "gemini-1.5-flash";
}

// Helper to execute generateContent with an automated model fallback list in case of quota or model issues
async function generateContentWithFallback(reqAi: any, requestedModel: string, options: any) {
  const fallbackModels = ["gemini-1.5-flash", "gemini-2.0-flash", "gemini-2.5-flash"];
  
  // Create an ordered array of models to try. Ensure the requested model is tried first, and avoid duplicates.
  const modelsToTry = [requestedModel];
  for (const m of fallbackModels) {
    if (!modelsToTry.includes(m)) {
      modelsToTry.push(m);
    }
  }

  let lastError: any = null;
  for (const model of modelsToTry) {
    try {
      console.log(`[Gemini] Attempting generation using model: ${model}`);
      const response = await reqAi.models.generateContent({
        ...options,
        model: model,
      });
      console.log(`[Gemini] Generation succeeded with model: ${model}`);
      return response;
    } catch (err: any) {
      console.warn(`[Gemini] Failed with model ${model}:`, err.message || err);
      lastError = err;
    }
  }
  throw lastError;
}

// Timetable schema for JSON generation
const timetableSchema = {
  type: Type.OBJECT,
  properties: {
    Monday: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          timeSlot: { type: Type.STRING, description: "e.g., 16:00 - 17:30" },
          durationMinutes: { type: Type.INTEGER }
        },
        required: ["subject", "topic", "timeSlot", "durationMinutes"]
      }
    },
    Tuesday: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          timeSlot: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER }
        },
        required: ["subject", "topic", "timeSlot", "durationMinutes"]
      }
    },
    Wednesday: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          timeSlot: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER }
        },
        required: ["subject", "topic", "timeSlot", "durationMinutes"]
      }
    },
    Thursday: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          timeSlot: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER }
        },
        required: ["subject", "topic", "timeSlot", "durationMinutes"]
      }
    },
    Friday: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          timeSlot: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER }
        },
        required: ["subject", "topic", "timeSlot", "durationMinutes"]
      }
    },
    Saturday: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          timeSlot: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER }
        },
        required: ["subject", "topic", "timeSlot", "durationMinutes"]
      }
    },
    Sunday: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          subject: { type: Type.STRING },
          topic: { type: Type.STRING },
          timeSlot: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER }
        },
        required: ["subject", "topic", "timeSlot", "durationMinutes"]
      }
    }
  },
  required: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
};

// Flashcards schema for JSON generation
const flashcardsSchema = {
  type: Type.OBJECT,
  properties: {
    cards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING }
        },
        required: ["question", "answer"]
      },
      description: "Array of exactly 10 study flashcards"
    }
  },
  required: ["cards"]
};

// Mindmap schema for JSON generation
const mindmapSchema = {
  type: Type.OBJECT,
  properties: {
    topic: { type: Type.STRING },
    branches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          subtopics: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        },
        required: ["title", "subtopics"]
      }
    }
  },
  required: ["topic", "branches"]
};

// 1. AI Timetable Generator endpoint
app.post("/api/gemini/timetable", async (req, res) => {
  try {
    const { subjects, examDates } = req.body;
    if (!subjects || !Array.isArray(subjects) || subjects.length === 0) {
      return res.status(400).json({ error: "Subjects array is required" });
    }

    const examDatesStr = JSON.stringify(examDates || {});
    const prompt = `Generate a highly personalized and realistic weekly study timetable for a student studying these subjects: ${subjects.join(", ")}.
Here are their upcoming exam dates/information: ${examDatesStr}.
Make sure to allocate appropriate study sessions across Monday to Sunday, leaving sensible breaks and focusing slightly more on subjects with upcoming exams.
Provide exactly the structured weekly schedule.`;

    const reqAi = getAiClient(req);
    const model = getModelName(req);
    const response = await generateContentWithFallback(reqAi, model, {
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: timetableSchema,
      }
    });

    const text = response.text || "{}";
    res.json(JSON.parse(text));
  } catch (error: any) {
    console.error("Timetable generation error:", error);
    res.status(500).json({ error: error.message || "Failed to generate timetable" });
  }
});

// 2. AI Study Notes endpoint
app.post("/api/gemini/notes", async (req, res) => {
  try {
    const { subject, confidenceLevel } = req.body;
    if (!subject) {
      return res.status(400).json({ error: "Subject is required" });
    }

    const confidence = confidenceLevel || 3;
    const prompt = `Generate comprehensive, highly structured study notes for the subject: "${subject}".
The student's self-assessed confidence level in this subject is ${confidence}/5 (where 1 is struggling and 5 is fully mastered).
${confidence <= 2 ? "Since the student has low confidence, explain core concepts with extra clarity, simple analogies, step-by-step examples, and practical tips." : "Since the student has higher confidence, focus on key summaries, formulas, quick revision points, and common traps."}
Format the output in professional Markdown with beautiful sections, bullet points, headers, bold key concepts, and actionable study advice. Make sure to cover the subject in depth so it feels like a high-value textbook study resource.`;

    const reqAi = getAiClient(req);
    const model = getModelName(req);
    const response = await generateContentWithFallback(reqAi, model, {
      contents: prompt,
    });

    res.json({ content: response.text || "No notes generated." });
  } catch (error: any) {
    console.error("Notes generation error:", error);
    res.status(500).json({ error: error.message || "Failed to generate notes" });
  }
});

// 3. AI Flashcards endpoint
app.post("/api/gemini/flashcards", async (req, res) => {
  try {
    const { topic } = req.body;
    if (!topic) {
      return res.status(400).json({ error: "Topic/Text is required" });
    }

    const prompt = `Generate exactly 10 high-quality flashcards for the topic or textbook excerpt: "${topic}".
Each card must have a clear, concise question on the front, and a direct, highly informative answer on the back.
Make sure they are perfect for quick recall and covers all key terms, formulas, dates, or concepts related to the topic.`;

    const reqAi = getAiClient(req);
    const model = getModelName(req);
    const response = await generateContentWithFallback(reqAi, model, {
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: flashcardsSchema,
      }
    });

    const text = response.text || "{\"cards\": []}";
    res.json(JSON.parse(text));
  } catch (error: any) {
    console.error("Flashcards generation error:", error);
    res.status(500).json({ error: error.message || "Failed to generate flashcards" });
  }
});

// 4. AI Mindmap endpoint
app.post("/api/gemini/mindmap", async (req, res) => {
  try {
    const { topic } = req.body;
    if (!topic) {
      return res.status(400).json({ error: "Topic is required" });
    }

    const prompt = `Create a structured mind map for the topic: "${topic}".
Identify 4-6 main branches, and for each branch, generate 3-5 key subtopics or concepts.
Return the structure exactly in JSON with nodes and connections representing a hierarchical tree centered on the topic.`;

    const reqAi = getAiClient(req);
    const model = getModelName(req);
    const response = await generateContentWithFallback(reqAi, model, {
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: mindmapSchema,
      }
    });

    const text = response.text || "{}";
    res.json(JSON.parse(text));
  } catch (error: any) {
    console.error("Mindmap generation error:", error);
    res.status(500).json({ error: error.message || "Failed to generate mindmap" });
  }
});

// 5. AI Study Bot chat endpoint
app.post("/api/gemini/chat", async (req, res) => {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Messages array is required" });
    }

    // Convert client messages to Gemini API format (role 'user' or 'model')
    const contents = messages.map((m: any) => ({
      role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.content || m.text }]
    }));

    const reqAi = getAiClient(req);
    const model = getModelName(req);
    const response = await generateContentWithFallback(reqAi, model, {
      contents: contents,
      config: {
        systemInstruction: "You are Axis, a friendly AI study assistant. Help students understand topics, explain concepts clearly, and always relate answers back to their subjects. Encourage them to stay consistent. Provide answers in friendly, beautifully formatted markdown.",
      }
    });

    res.json({ content: response.text || "" });
  } catch (error: any) {
    console.error("Chat error:", error);
    res.status(500).json({ error: error.message || "Failed to chat" });
  }
});

// Static assets & dev server configuration
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    
    // Fallbacks for HTML static pages
    app.get('/', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    app.get('/auth.html', (req, res) => {
      res.sendFile(path.join(distPath, 'auth.html'));
    });
    app.get('/dashboard.html', (req, res) => {
      res.sendFile(path.join(distPath, 'dashboard.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Axis Full-Stack Server running on port ${PORT}`);
  });
}

startServer();
