// backend/index.js
import express from "express";
import dotenv from "dotenv";
import { GoogleGenerativeAI } from "@google/generative-ai";
import cors from "cors";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Initialize Google Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

// In-memory task list (temporary storage)
let tasks = [];

// Helper: build conversation context for AI
const buildContext = (conversation) => {
  if (!conversation || conversation.length === 0) return "";
  return conversation
    .map((msg) => `${msg.sender === "user" ? "User" : "AI"}: ${msg.content}`)
    .join("\n");
};

// Route to handle user questions
// backend/index.js
app.post("/ask", async (req, res) => {
  try {
    const { question, conversation } = req.body;

    const context = buildContext(conversation);

    const prompt = `
You are Mark AI, a friendly assistant.
- Always reply in strict JSON format.
- If it's about scheduling, respond like:
  {"reply": "✅ Meeting saved.", "task": {"title": "Meeting", "date": "YYYY-MM-DD", "time": "HH:mm"}}
- Otherwise:
  {"reply": "...", "task": null}

Conversation so far:
${context ? context + "\n" : ""}
User asked: "${question}"
    `;

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    let parsed;
    try {
      let cleanText = text.trim();
      if (cleanText.startsWith("```")) {
        cleanText = cleanText.replace(/^```[a-z]*\n?/i, "").replace(/```$/, "");
      }
      parsed = JSON.parse(cleanText);
    } catch {
      parsed = { reply: text.trim(), task: null };
    }

    if (parsed.task) {
      // Ensure proper structure
      const { title, date, time } = parsed.task;
      if (title && date && time) {
        tasks.push(parsed.task);
      } else {
        parsed.task = null; // discard invalid
      }
    }

    res.json({ reply: parsed.reply, task: parsed.task });
  } catch (error) {
    console.error("❌ Error in /ask route:", error);
    res.status(500).json({ error: "Something went wrong" });
  }
});


// Route to get all tasks
app.get("/tasks", (req, res) => {
  res.json({ tasks });
});

app.listen(5000, () =>
  console.log("✅ Mark AI backend running at http://localhost:5000")
);
