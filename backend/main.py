"""
Speech-to-Text (STT) & Text-to-Speech (TTS) Backend API
Uses OpenAI Whisper for STT and gTTS/pyttsx3 for TTS
"""

import json
import logging
import os
import tempfile
import time
from pathlib import Path

import whisper
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
for _p in [
    r"D:\ffmpeg\ffmpeg-8.0.1-essentials_build\bin",
    r"D:\ffmpeg\ffmpeg-8.0.1-essentials_build\bin",
    r"D:\ffmpeg\ffmpeg-8.0.1-essentials_build\bin",
    r"D:\ffmpeg\ffmpeg-8.0.1-essentials_build\bin",
]:

    if os.path.exists(_p):
# Tell ffmpeg where to find the executable
     os.environ["PATH"] += os.pathsep + _p

# TTS
# Audio processing
import librosa
import numpy as n
import soundfile as sf
from gtts import gTTS

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="STT & TTS API",
    description="Speech-to-Text and Text-to-Speech API using Whisper and gTTS",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load Whisper model at startup
MODEL_SIZE = os.getenv("WHISPER_MODEL", "base")  # tiny, base, small, medium, large
whisper_model = None

@app.on_event("startup")
async def load_model():
    global whisper_model
    logger.info(f"Loading Whisper model: {MODEL_SIZE}")
    whisper_model = whisper.load_model(MODEL_SIZE)
    logger.info("Whisper model loaded successfully!")

# ─────────────────────────────────────────────
#  STT Endpoint
# ─────────────────────────────────────────────

@app.post("/api/stt", summary="Speech to Text")
async def speech_to_text(
    audio: UploadFile = File(...),
    language: str = Form(default=None),
    task: str = Form(default="transcribe"),  # transcribe or translate
):
    """
    Convert uploaded audio file to text using OpenAI Whisper.
    
    - **audio**: Audio file (wav, mp3, m4a, ogg, webm, etc.)
    - **language**: Optional language code (e.g., 'en', 'fr', 'es'). Auto-detects if not provided.
    - **task**: 'transcribe' (keep original language) or 'translate' (translate to English)
    """
    if whisper_model is None:
        raise HTTPException(status_code=503, detail="Model not loaded yet. Please try again.")

    # Validate file type
    allowed_types = {
        "audio/wav", "audio/wave", "audio/x-wav",
        "audio/mpeg", "audio/mp3",
        "audio/mp4", "audio/x-m4a",
        "audio/ogg", "audio/webm",
        "audio/flac", "audio/aac",
        "video/webm",  # browser recordings often come as webm
    }

    # Save uploaded file to temp
    suffix = Path(audio.filename).suffix if audio.filename else ".wav"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        content = await audio.read()
        tmp.write(content)
        tmp_path = tmp.name

    try:
        start_time = time.time()

        # Transcribe with Whisper
        options = {
            "task": task,
            "fp16": False,  # use fp32 for CPU compatibility
        }
        if language:
            options["language"] = language

        result = whisper_model.transcribe(tmp_path, **options)
        elapsed = time.time() - start_time

        # Compute audio duration for RTF
        try:
            audio_data, sr = librosa.load(tmp_path, sr=None, mono=True)
            audio_duration = len(audio_data) / sr
            rtf = elapsed / audio_duration if audio_duration > 0 else 0
        except Exception:
            audio_duration = 0
            rtf = 0

        # Calculate WER against a reference if provided (here we just return raw output)
        segments = [
            {
                "id": s["id"],
                "start": round(s["start"], 2),
                "end": round(s["end"], 2),
                "text": s["text"].strip(),
            }
            for s in result.get("segments", [])
        ]

        return JSONResponse({
            "status": "success",
            "text": result["text"].strip(),
            "language": result.get("language", "unknown"),
            "segments": segments,
            "metrics": {
                "processing_time_seconds": round(elapsed, 3),
                "audio_duration_seconds": round(audio_duration, 3),
                "real_time_factor": round(rtf, 3),
                "model_size": MODEL_SIZE,
            }
        })

    except Exception as e:
        logger.error(f"STT error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        os.unlink(tmp_path)


# ─────────────────────────────────────────────
#  TTS Endpoint
# ─────────────────────────────────────────────

@app.post("/api/tts", summary="Text to Speech")
async def text_to_speech(
    text: str = Form(...),
    language: str = Form(default="en"),
    slow: bool = Form(default=False),
):
    """
    Convert text to speech using gTTS.
    
    - **text**: Text to convert to speech
    - **language**: Language code (e.g., 'en', 'fr', 'es', 'de', 'hi')
    - **slow**: Whether to speak slowly
    """
    if not text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty")
    if len(text) > 5000:
        raise HTTPException(status_code=400, detail="Text too long (max 5000 characters)")

    try:
        start_time = time.time()

        tts = gTTS(text=text, lang=language, slow=slow)

        with tempfile.NamedTemporaryFile(delete=False, suffix=".mp3") as tmp:
            tts.save(tmp.name)
            tmp_path = tmp.name

        elapsed = time.time() - start_time
        file_size = os.path.getsize(tmp_path)

        logger.info(f"TTS generated in {elapsed:.3f}s, size: {file_size} bytes")

        return FileResponse(
            tmp_path,
            media_type="audio/mpeg",
            filename="tts_output.mp3",
            headers={
                "X-Processing-Time": str(round(elapsed, 3)),
                "X-File-Size": str(file_size),
                "X-Language": language,
            }
        )

    except Exception as e:
        logger.error(f"TTS error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
#  Health & Info Endpoints
# ─────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {
        "status": "healthy",
        "model_loaded": whisper_model is not None,
        "model_size": MODEL_SIZE,
    }

@app.get("/api/languages")
async def get_languages():
    """Returns supported languages for TTS (gTTS supports 70+ languages)."""
    languages = {
        "en": "English",
        "es": "Spanish",
        "fr": "French",
        "de": "German",
        "it": "Italian",
        "pt": "Portuguese",
        "nl": "Dutch",
        "ru": "Russian",
        "zh": "Chinese",
        "ja": "Japanese",
        "ko": "Korean",
        "ar": "Arabic",
        "hi": "Hindi",
        "bn": "Bengali",
        "sv": "Swedish",
        "pl": "Polish",
        "tr": "Turkish",
        "uk": "Ukrainian",
        "vi": "Vietnamese",
        "th": "Thai",
    }
    return {"languages": languages}

@app.get("/api/models")
async def get_models():
    """Returns available Whisper model sizes."""
    return {
        "models": [
            {"name": "tiny", "parameters": "39M", "speed": "~32x", "description": "Fastest, lowest accuracy"},
            {"name": "base", "parameters": "74M", "speed": "~16x", "description": "Good balance (default)"},
            {"name": "small", "parameters": "244M", "speed": "~6x", "description": "Better accuracy"},
            {"name": "medium", "parameters": "769M", "speed": "~2x", "description": "High accuracy"},
            {"name": "large", "parameters": "1550M", "speed": "~1x", "description": "Best accuracy, slowest"},
        ],
        "current": MODEL_SIZE
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
