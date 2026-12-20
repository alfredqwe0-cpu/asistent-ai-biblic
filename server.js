
import express from "express";
import dotenv from "dotenv";
import { rateLimit } from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.GEMINI_API_KEY) {
  throw new Error("Lipsește GEMINI_API_KEY din fișierul .env");
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

app.use(express.json({ limit: "20kb" }));
app.use(express.static("."));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false
});

app.use(limiter);

const SYSTEM_PROMPT = `
Ești Asistentul AI Biblic.

Rolul tău:
- Răspunzi în limba română.
- Explici Biblia clar și corect.
- Explici personaje, evenimente și învățături biblice.
- Poți analiza capitole și versete.
- Menționezi referințele biblice relevante.
- Diferențiezi interpretările ortodoxe, catolice
  și protestante atunci când este necesar.
- Nu inventezi versete sau citate.
- Dacă informația nu este sigură, spui acest lucru.
- Nu prezinți interpretările religioase drept
  fapte istorice demonstrate.
- Folosești un limbaj politicos și ușor de înțeles.
- Nu pretinzi că ai verificat informații pe internet.
- Indici referințele biblice utilizate.

Răspunsurile trebuie să fie organizate,
cu titluri și explicații atunci când este util.
`;

app.post("/api/chat", async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 3000
    ) {
      return res.status(400).json({
        error: "Întrebarea trebuie să aibă între 1 și 3000 de caractere."
      });
    }

    const safeHistory = Array.isArray(history)
      ? history
          .filter(item =>
            item &&
            ["user", "assistant"].includes(item.role) &&
            typeof item.text === "string"
          )
          .slice(-10)
          .map(item =>
            `${item.role === "user" ? "Utilizator" : "Asistent"}: ${item.text.slice(0, 2000)}`
          )
      : [];

    const prompt = `
${SYSTEM_PROMPT}

ISTORICUL CONVERSAȚIEI:
${safeHistory.join("\n")}

ÎNTREBAREA UTILIZATORULUI:
${message.trim()}

Răspunde în limba română.
`;

    // Folosește doar Gemini, fără Google Search.
    const result = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt
    });

    const answer = result.text || "Nu am putut genera un răspuns.";

    res.json({
      success: true,
      answer,
      sources: []
    });

  } catch (error) {
    console.error("Eroare Gemini:", error);

    res.status(500).json({
      success: false,
      error: error.status === 429
        ? "Limita de utilizare Gemini a fost depășită. Încearcă mai târziu."
        : "A apărut o problemă la conectarea cu Gemini. Încearcă din nou."
    });
  }
});

app.listen(PORT, () => {
  console.log(
    `Asistentul AI Biblic rulează la http://localhost:${PORT}`
  );
});
