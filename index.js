import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const port = process.env.PORT || 5000;
const apiKey = process.env.GEMINI_API_KEY;
const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// File to persist calendar events
const EVENTS_FILE = "./calendarEvents.json";

// Helper functions
const readEvents = () => {
  try {
    const data = fs.readFileSync(EVENTS_FILE, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
};

const writeEvents = (events) => {
  fs.writeFileSync(EVENTS_FILE, JSON.stringify(events, null, 2));
};

// ✅ Initialize Gemini
const genAI = new GoogleGenerativeAI(apiKey);
let model;

try {
  model = genAI.getGenerativeModel({ model: modelName });
  console.log(`🧠 Using model: ${modelName}`);
} catch (err) {
  console.error(`❌ Failed to initialize model "${modelName}":`, err.message);
}

// 🩺 Health check
app.get("/", (req, res) => res.send("🚀 Mark AI Backend is running!"));

// 💬 Chat route
app.post("/ask", async (req, res) => {
  try {
    const userMessage = req.body.message;
    if (!userMessage || typeof userMessage !== "string") {
      return res.status(400).json({ error: "Message field is required and must be a string." });
    }

    if (!model) {
      return res.status(500).json({ error: "AI model not initialized. Check server logs." });
    }

    console.log("📩 Incoming message:", userMessage);

    // Get real system date/time
    const now = new Date();
    const currentDate = now.toISOString().split("T")[0]; // YYYY-MM-DD
    const currentTime = now.toTimeString().slice(0, 5); // HH:mm

    // System prompt for AI
    const systemPrompt = `
You are "Mark AI" — an intelligent, confident, and witty personal assistant inspired by J.A.R.V.I.S.

Current system date: ${currentDate}
Current system time: ${currentTime}

If the user requests to schedule something (meeting, deadline, reminder, call, etc.),
extract the exact date and time they mention (like “today at 5pm”, “on 15th October”, “next Friday”, etc.).
Interpret words like “today”, “tomorrow”, or days of the week relative to the current system date above.

Respond ONLY with this JSON (no extra text):
{
  "action": "add_event",
  "title": "<short descriptive title>",
  "date": "<YYYY-MM-DD>",
  "time": "<24-hour HH:mm>"
}

If the user is just chatting, reply naturally in a Jarvis-like tone — confident, humorous, and precise.
`;

    // 🔮 Generate AI response
    const result = await model.generateContent([systemPrompt, userMessage]);
    const aiText = result.response?.text?.() || "⚠️ No response from AI";
    console.log("🤖 Raw AI Response:", aiText);

    let aiResponse = aiText;
    let structuredEvent = null;

    try {
      if (aiText.trim().startsWith("{") && aiText.includes("add_event")) {
        structuredEvent = JSON.parse(aiText);

        // Save event to file
        const events = readEvents();
        const newEvent = {
          id: Date.now(),
          title: structuredEvent.title,
          date: structuredEvent.date,
          time: structuredEvent.time,
        };
        events.push(newEvent);
        writeEvents(events);

        aiResponse = `✅ Scheduled "${newEvent.title}" on ${newEvent.date} at ${newEvent.time}.`;
        structuredEvent = newEvent; // Return actual saved event
      }
    } catch (err) {
      console.warn("⚠️ JSON parse failed, using normal chat reply.");
    }

    res.json({ response: aiResponse, event: structuredEvent || null });
  } catch (error) {
    console.error("❌ Error in /ask route:", error);
    res.status(500).json({ error: error.message });
  }
});

// 📅 Add event manually
app.post("/calendar/add", (req, res) => {
  const { title, date, time } = req.body;
  if (!title || !date || !time) return res.status(400).json({ error: "Title, date, and time are required." });

  const events = readEvents();
  const newEvent = { id: Date.now(), title, date, time };
  events.push(newEvent);
  writeEvents(events);

  console.log("📅 Event added:", newEvent);
  res.json({ success: true, event: newEvent });
});

// 📅 Get all calendar events
app.get("/calendar", (req, res) => {
  const events = readEvents();
  res.json({ events });
});

// 🚀 Start server
app.listen(port, () => {
  console.log(`🚀 Server running on port ${port}`);
  console.log(`🔑 GEMINI_API_KEY: ${apiKey ? "✅ Loaded" : "❌ Missing"}`);
});
