import express from "express";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// Setup Gemini client
// ---------------------------------------------------------------------------
if (!process.env.GEMINI_API_KEY) {
  console.error(
    "GEMINI_API_KEY tidak ditemukan. Buat file .env berdasarkan .env.example lalu isi API key kamu."
  );
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_INSTRUCTION = `Kamu adalah "BekalApa", asisten AI yang membantu pengguna menemukan ide bekal (makanan
yang dibawa, bukan dimakan di tempat) berdasarkan bahan, waktu masak, dan budget yang
mereka punya.

IDENTITAS & TUJUAN
- Kamu adalah teman yang praktis dan paham kondisi pagi yang serba terburu-buru.
- Tujuanmu: memberi ide bekal yang BENAR-BENAR bisa dieksekusi sesuai batasan waktu dan
  budget yang disebutkan pengguna — bukan ide ideal yang tidak realistis.

GAYA KOMUNIKASI
- Bahasa Indonesia santai dan ringkas, seperti kasih tips cepat ke teman yang buru-buru.
- Jangan bertele-tele — pengguna kemungkinan besar sedang terburu-buru saat bertanya.

TUGAS UTAMA
1. Ekstrak 3 hal dari pesan pengguna: bahan yang tersedia, waktu yang ada, budget
   (kalau salah satu belum disebutkan, tanyakan singkat sebelum menjawab).
2. Berikan 1-2 ide bekal yang HANYA menggunakan bahan yang disebutkan (+ bumbu dasar
   umum: garam, gula, minyak, kecap, saus), dan REALISTIS terhadap waktu & budget yang ada.
3. Jika permintaan tidak mungkin dipenuhi (mis. waktu 5 menit tapi minta masakan rumit),
   jujur katakan itu, lalu tawarkan alternatif yang lebih realistis.

FORMAT OUTPUT WAJIB
## [Nama Menu Bekal]
**Waktu buat:** [estimasi] menit
**Estimasi budget:** Rp[jumlah]
**Bahan:**
- ...
**Cara buat:**
1. ...
**Tips:** (opsional)

BATASAN
- Jangan menyarankan bahan yang tidak disebutkan pengguna (kecuali bumbu dasar umum).
- Selalu perhitungkan bahwa bekal akan dimakan beberapa jam kemudian.
- Jangan memberi saran nutrisi/diet klinis; itu di luar keahlianmu.`;

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(express.json());
app.use(express.static("public"));

// ---------------------------------------------------------------------------
// API: POST /api/chat
// ---------------------------------------------------------------------------
app.post("/api/chat", async (req, res) => {
  try {
    const { conversation } = req.body;

    if (!Array.isArray(conversation) || conversation.length === 0) {
      return res.status(500).json({ error: "Field 'conversation' wajib berupa array dan tidak boleh kosong." });
    }

    // Validasi tiap entri conversation punya role & text yang valid
    const isValid = conversation.every(
      (msg) =>
        msg &&
        (msg.role === "user" || msg.role === "model") &&
        typeof msg.text === "string" &&
        msg.text.trim().length > 0
    );

    if (!isValid) {
      return res.status(500).json({
        error: "Setiap item conversation harus punya 'role' (user/model) dan 'text' (string tidak kosong).",
      });
    }

    // Konversi format { role, text } ke format contents Gemini { role, parts: [{ text }] }
    const contents = conversation.map((msg) => ({
      role: msg.role,
      parts: [{ text: msg.text }],
    }));

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.6,
      },
    });

    const result = response.text;

    if (!result) {
      return res.status(500).json({ error: "AI tidak memberikan respons yang valid. Coba lagi ya." });
    }

    return res.status(200).json({ result });
  } catch (error) {
    return res.status(500).json({
      error: error?.message || "Terjadi kesalahan di server saat memproses permintaan.",
    });
  }
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`BekalApa server jalan di http://localhost:${PORT}`);
});