# 🍱 BekalApa

> **Bingung bekal apa? Tinggal bilang bahan, waktu, budget.**

Chatbot AI yang bantu kamu nemuin ide bekal yang realistis — sesuai bahan yang ada, waktu masak yang tersedia, dan budget yang harus dijaga. Bukan resep ideal yang nggak nyambung sama kondisi pagi hari yang serba buru-buru.

---

## 📖 Tentang Project

**Problem:** Orang tua yang bekalin anak sekolah, atau anak kos & pekerja muda yang mau hemat, sering kehabisan ide bekal pas pagi hari — padahal waktu masak terbatas dan budget harus dijaga.

**Solution:** BekalApa menerima 3 input (bahan yang ada, waktu yang tersedia, budget), lalu memberi 1-2 ide bekal yang **benar-benar bisa dieksekusi** sesuai batasan tersebut, lengkap dengan cara buatnya. Kalau permintaan nggak realistis (misal waktu 5 menit tapi minta masakan rumit), BekalApa jujur bilang dan kasih alternatif yang lebih masuk akal.

**Target user:** Orang tua, pekerja muda, anak kos.

---

## ✨ Fitur

- **Chatbot AI ide bekal** — ditenagai Google Gemini API, kasih resep sesuai bahan/waktu/budget yang disebutkan, bukan resep generik.
- **Kartu bekal rapi** — jawaban AI (markdown) di-parse jadi kartu resep visual: judul, badge waktu & budget, daftar bahan, langkah cara buat, dan tips — bukan teks `##`/`**` mentah. Ada fallback ke teks biasa kalau format AI nggak konsisten, jadi nggak pernah blank/crash.
- **Widget chat mengambang** — landing page fokus jadi halaman cerita produk; chatbot-nya sendiri diakses lewat launcher pojok kanan bawah (pola familiar ala widget chat), lengkap teaser bubble yang ngundang interaksi.
- **Riwayat lokal** — setiap ide bekal yang didapat otomatis tersimpan di `localStorage` browser, bisa dibuka lagi kapan aja lewat panel Riwayat.
- **Share kartu bekal** — satu klik, kartu bekal di-screenshot jadi gambar PNG (pakai `html2canvas`) — bisa langsung dibagikan lewat share sheet native (mobile) atau didownload.
- **Quick reaction** — 👍/👎 di tiap kartu buat feedback cepat.
- **Input yang toleran** — format singkat kayak `10rb`/`20k` atau angka waktu polos (`20`) otomatis dirapikan (`Rp10.000`, `20 menit`) sebelum dikirim ke AI.
- **Fully responsive** — dioptimalkan buat dipakai di HP, karena target user sering pakai HP pagi hari sambil buru-buru.

---

## 🛠️ Tech Stack

| Bagian    | Teknologi                                              |
| --------- | -------------------------------------------------------|
| Frontend  | Vanilla JavaScript, HTML, CSS (tanpa framework/library UI) |
| Backend   | Node.js + Express (ES Modules)                          |
| AI Model  | Google Gemini API — `@google/genai`, model `gemini-2.5-flash` |
| Fitur share | [`html2canvas`](https://html2canvas.hertzen.com/) (via CDN) |

---

## 🚀 Cara Install & Menjalankan

### 1. Clone repository
```bash
git clone https://github.com/USERNAME/bekalapa.git
cd bekalapa
```

### 2. Install dependencies
```bash
npm install
```

### 3. Setup environment variable
Salin `.env.example` jadi `.env`, lalu isi API key Gemini kamu:
```bash
cp .env.example .env
```
```env
GEMINI_API_KEY=isi_api_key_kamu_di_sini
PORT=3000
```
> Belum punya API key? Bikin gratis di [Google AI Studio](https://aistudio.google.com/apikey).

### 4. Jalankan server
```bash
npm start
```

### 5. Buka di browser
```
http://localhost:3000
```

---

## 🔑 Environment Variables

| Variable         | Wajib | Keterangan                                  |
| ---------------- | ----- | -------------------------------------------- |
| `GEMINI_API_KEY`  | ✅    | API key Google Gemini buat akses model AI     |
| `PORT`            | ❌    | Port server (default: `3000`)                 |

---

## 📁 Struktur Folder

```
bekalapa/
├── public/
│   ├── index.html      # Markup landing page + widget chat
│   ├── script.js        # Logic frontend: parser, widget, riwayat, share
│   └── style.css         # Styling (tema hijau tosca + oranye + aksen rust)
├── .env.example          # Contoh environment variable
├── .gitignore
├── index.js               # Server Express + integrasi Gemini API
├── package.json
└── README.md
```

---

## 🔌 API Contract

**`POST /api/chat`**

Request:
```json
{
  "conversation": [
    { "role": "user", "text": "Bahan yang ada: telur, nasi. Waktu yang tersedia: 15 menit. Budget: Rp10.000." }
  ]
}
```

Response sukses (200):
```json
{ "result": "## Nasi Goreng Telur\n**Waktu buat:** 10 menit\n..." }
```

Response error (500):
```json
{ "error": "pesan error di sini" }
```

---

## 🤖 Development Process

Project ini dibangun dengan bantuan AI coding assistant (Claude), menggunakan prompt terstruktur yang mencakup:
- **System instruction** lengkap buat kepribadian & format jawaban AI
- **Kontrak API** yang jelas (request/response shape)
- **Spesifikasi UI/UX** detail per komponen (form, kartu resep, widget, dsb)

Development dilakukan bertahap (backend → frontend → polish) dengan review & iterasi desain di tiap tahap berdasarkan feedback langsung terhadap hasil visual.

---

## 📄 Lisensi

Project ini dibuat untuk keperluan portfolio. Bebas dipakai sebagai referensi belajar.