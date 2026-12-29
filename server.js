const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = process.env.PORT || 3000;

app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "20kb" }));

// Allow only your configured VIDIORA website.
const allowedOrigins = (process.env.FRONTEND_ORIGIN || "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed"));
  }
}));

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "VIDIORA AI Backend",
    aiConfigured: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.post("/api/generate-text", aiLimiter, async (req, res) => {
  try {
    const prompt = req.body?.prompt;

    if (typeof prompt !== "string" ||
        prompt.trim().length < 1 ||
        prompt.length > 4000) {
      return res.status(400).json({
        error: "Prompt must contain 1–4000 characters."
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "Google AI is not configured yet."
      });
    }

    const { GoogleGenAI } = await import("@google/genai");
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY
    });

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_TEXT_MODEL || "gemini-3.8-flash",
      contents: prompt.trim()
    });

    res.json({ text: response.text || "" });

  } catch (error) {
    console.error("AI request failed:", error.message);
    res.status(502).json({
      error: "Google AI request failed. Please try again."
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`VIDIORA AI backend running on port ${PORT}`);
});
