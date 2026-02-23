# 🎙 Voice Studio — STT & TTS

A full-stack Speech-to-Text (STT) and Text-to-Speech (TTS) application with:
- **Backend**: Python + FastAPI + OpenAI Whisper + gTTS
- **Frontend**: React + Vite with live waveform visualization

---

## 📁 Project Structure

```
stt-tts-project/
├── backend/
│   ├── main.py              # FastAPI app (STT + TTS endpoints)
│   ├── requirements.txt     # Python dependencies
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.jsx          # Main React component
│   │   └── main.jsx         # Entry point
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   ├── nginx.conf
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## 🚀 Quick Start

### Option 1: Docker Compose (Recommended)

```bash
docker-compose up --build
```

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs

---

### Option 2: Manual Setup

#### Backend

```bash
cd backend

# Install system dependencies (Ubuntu/Debian)
sudo apt-get install ffmpeg libsndfile1

# Install Python dependencies
pip install -r requirements.txt

# Run server
uvicorn main:app --reload --port 8000
```

> To use a larger Whisper model for better accuracy:
> ```bash
> WHISPER_MODEL=small uvicorn main:app --reload
> ```

#### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

---

## 🔌 API Endpoints

### POST `/api/stt` — Speech to Text

| Field | Type | Description |
|-------|------|-------------|
| `audio` | File | Audio file (wav/mp3/webm/ogg/flac/m4a) |
| `language` | string | Language code (optional, auto-detects) |
| `task` | string | `transcribe` or `translate` (to English) |

**Response:**
```json
{
  "status": "success",
  "text": "Hello world, this is a test.",
  "language": "en",
  "segments": [
    { "id": 0, "start": 0.0, "end": 1.5, "text": "Hello world," },
    { "id": 1, "start": 1.5, "end": 3.2, "text": "this is a test." }
  ],
  "metrics": {
    "processing_time_seconds": 0.842,
    "audio_duration_seconds": 3.2,
    "real_time_factor": 0.263,
    "model_size": "base"
  }
}
```

---

### POST `/api/tts` — Text to Speech

| Field | Type | Description |
|-------|------|-------------|
| `text` | string | Text to synthesize (max 5000 chars) |
| `language` | string | Language code (e.g., `en`, `fr`, `hi`) |
| `slow` | bool | Slow speech mode |

**Response:** `audio/mpeg` binary stream (MP3 file)

---

### GET `/api/health` — Health Check
### GET `/api/languages` — Supported Languages
### GET `/api/models` — Available Whisper Models

---

## 🧠 ML Architecture

### Speech-to-Text Pipeline
```
Audio Input
    → FFmpeg decode (any format → PCM)
    → Mel Spectrogram (80 filters, 25ms window)
    → Whisper Encoder (Transformer)
    → Whisper Decoder (Autoregressive)
    → Text Output + Timestamps
```

**Whisper Model Sizes:**

| Model | Params | Speed | Use Case |
|-------|--------|-------|----------|
| tiny  | 39M    | ~32×  | Edge/mobile |
| base  | 74M    | ~16×  | Default (good balance) |
| small | 244M   | ~6×   | Better accuracy |
| medium| 769M   | ~2×   | High accuracy |
| large | 1550M  | ~1×   | Best accuracy |

### Text-to-Speech Pipeline
```
Text Input
    → gTTS (Google Text-to-Speech API)
    → MP3 Audio Stream
    → Browser Audio Playback
```

---

## 📊 Evaluation Metrics

| Metric | Description |
|--------|-------------|
| **WER** | Word Error Rate = (S+D+I)/N |
| **RTF** | Real-Time Factor = processing_time/audio_duration |
| **Latency** | Time from audio end to first text token |

### Benchmark (Whisper base, LibriSpeech test-clean)
- WER: ~4.2%
- RTF: ~0.06× (CPU), ~0.01× (GPU)

---

## 🔧 Configuration

| Environment Variable | Default | Options |
|---------------------|---------|---------|
| `WHISPER_MODEL` | `base` | `tiny`, `base`, `small`, `medium`, `large` |

---

## 🌍 Supported Languages (STT)
Whisper supports 99+ languages including: English, Spanish, French, German, Italian, Portuguese, Dutch, Russian, Chinese, Japanese, Korean, Arabic, Hindi, and many more.

## 🔊 Supported Languages (TTS)
gTTS supports 70+ languages with natural-sounding synthesis.

---

## 🔨 Key Challenges Addressed

1. **Background Noise**: Whisper is trained on noisy data, providing natural robustness.
2. **Accents/Dialects**: Whisper's multilingual training handles diverse accents well.
3. **Scalability**: FastAPI async endpoints + Uvicorn workers handle concurrent requests.
4. **Real-time Performance**: Optimized with fp16/fp32 fallback for CPU/GPU compatibility.

---

## 📦 Tech Stack

| Layer | Technology |
|-------|-----------|
| STT Model | OpenAI Whisper |
| TTS Engine | Google TTS (gTTS) |
| API Framework | FastAPI |
| Audio Processing | Librosa, FFmpeg |
| Frontend | React 18 + Vite |
| Containerization | Docker + Docker Compose |

---

## 🎨 Features

- 🎙 **Live Microphone Recording** with real-time waveform visualization
- 📁 **File Upload** support (WAV, MP3, M4A, OGG, FLAC, WebM)
- 🌐 **Auto language detection** or manual selection
- 🔄 **Translation mode** — transcribe and translate to English
- 📊 **Performance metrics** — RTF, processing time, audio duration
- ⏱ **Word-level timestamps** with segment timeline
- 🔊 **TTS with playback controls** and MP3 download
- 🐢 **Slow speech mode** for TTS
- ➡️ **STT → TTS pipeline** — use transcribed text directly in TTS
