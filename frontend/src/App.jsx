import { useState, useRef, useEffect, useCallback } from "react";

const API_BASE = "http://localhost:8000/api";

// ──────────────────────────────────────────────
// Waveform Visualizer
// ──────────────────────────────────────────────
function WaveformVisualizer({ isActive, analyser }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    const draw = () => {
      animRef.current = requestAnimationFrame(draw);
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      if (analyser && isActive) {
        const bufLen = analyser.frequencyBinCount;
        const data = new Uint8Array(bufLen);
        analyser.getByteFrequencyData(data);

        const barW = (W / bufLen) * 2.5;
        let x = 0;
        for (let i = 0; i < bufLen; i++) {
          const barH = (data[i] / 255) * H;
          const hue = 180 + (i / bufLen) * 60;
          ctx.fillStyle = `hsla(${hue}, 80%, 60%, 0.85)`;
          ctx.fillRect(x, H - barH, barW, barH);
          x += barW + 1;
        }
      } else {
        // Idle wave
        const t = Date.now() / 1000;
        ctx.beginPath();
        ctx.strokeStyle = isActive ? "#22d3ee" : "#334155";
        ctx.lineWidth = 2;
        for (let x = 0; x < W; x++) {
          const y = H / 2 + Math.sin((x / W) * Math.PI * 6 + t * 2) * (isActive ? 12 : 4);
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    };

    draw();
    return () => cancelAnimationFrame(animRef.current);
  }, [isActive, analyser]);

  return (
    <canvas
      ref={canvasRef}
      width={600}
      height={80}
      style={{ width: "100%", height: "80px", borderRadius: "8px" }}
    />
  );
}

// ──────────────────────────────────────────────
// Metric Badge
// ──────────────────────────────────────────────
function MetricBadge({ label, value, unit }) {
  return (
    <div className="metric-badge">
      <span className="metric-value">{value}</span>
      <span className="metric-unit">{unit}</span>
      <span className="metric-label">{label}</span>
    </div>
  );
}

// ──────────────────────────────────────────────
// Segment Timeline
// ──────────────────────────────────────────────
function SegmentTimeline({ segments }) {
  if (!segments?.length) return null;
  return (
    <div className="segment-timeline">
      <h4 className="segment-title">Word Segments</h4>
      <div className="segments-scroll">
        {segments.map((seg) => (
          <div key={seg.id} className="segment-item">
            <span className="seg-time">{seg.start}s – {seg.end}s</span>
            <span className="seg-text">{seg.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────
// Main App
// ──────────────────────────────────────────────
export default function App() {
  // STT state
  const [isRecording, setIsRecording] = useState(false);
  const [sttResult, setSttResult] = useState(null);
  const [sttLoading, setSttLoading] = useState(false);
  const [sttError, setSttError] = useState(null);
  const [sttLanguage, setSttLanguage] = useState("");
  const [sttTask, setSttTask] = useState("transcribe");
  const [uploadedFile, setUploadedFile] = useState(null);
  const [recordedBlob, setRecordedBlob] = useState(null);

  // TTS state
  const [ttsText, setTtsText] = useState("");
  const [ttsLanguage, setTtsLanguage] = useState("en");
  const [ttsSlow, setTtsSlow] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsAudioUrl, setTtsAudioUrl] = useState(null);
  const [ttsError, setTtsError] = useState(null);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);

  // Audio visualizer
  const [analyser, setAnalyser] = useState(null);

  // Refs
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const audioCtxRef = useRef(null);
  const ttsAudioRef = useRef(null);
  const fileInputRef = useRef(null);

  const LANGUAGES = {
    "": "Auto-detect",
    en: "English", es: "Spanish", fr: "French", de: "German",
    it: "Italian", pt: "Portuguese", zh: "Chinese", ja: "Japanese",
    ko: "Korean", ar: "Arabic", hi: "Hindi", ru: "Russian",
    nl: "Dutch", sv: "Swedish", pl: "Polish", tr: "Turkish",
  };

  const TTS_LANGUAGES = {
    en: "English", es: "Spanish", fr: "French", de: "German",
    it: "Italian", pt: "Portuguese", zh: "Chinese", ja: "Japanese",
    ko: "Korean", ar: "Arabic", hi: "Hindi", ru: "Russian",
    nl: "Dutch", sv: "Swedish", pl: "Polish", tr: "Turkish",
    vi: "Vietnamese", th: "Thai", uk: "Ukrainian", bn: "Bengali",
  };

  // ── Recording ──────────────────────────────
  const startRecording = useCallback(async () => {
    setSttError(null);
    setRecordedBlob(null);
    setSttResult(null);
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Visualizer setup
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyserNode = ctx.createAnalyser();
      analyserNode.fftSize = 256;
      source.connect(analyserNode);
      setAnalyser(analyserNode);

      const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (e) => chunksRef.current.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setRecordedBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close();
        setAnalyser(null);
      };
      mr.start();
      setIsRecording(true);
    } catch (e) {
      setSttError("Microphone access denied: " + e.message);
    }
  }, []);

  const stopRecording = useCallback(() => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  }, []);

  // ── Transcribe ─────────────────────────────
  const transcribe = useCallback(async (blob, filename) => {
    setSttLoading(true);
    setSttError(null);
    setSttResult(null);
    try {
      const form = new FormData();
      form.append("audio", blob, filename || "recording.webm");
      if (sttLanguage) form.append("language", sttLanguage);
      form.append("task", sttTask);

      const res = await fetch(`${API_BASE}/stt`, { method: "POST", body: form });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Transcription failed");
      }
      const data = await res.json();
      setSttResult(data);
    } catch (e) {
      setSttError(e.message);
    } finally {
      setSttLoading(false);
    }
  }, [sttLanguage, sttTask]);

  // Auto-transcribe when recording stops
  useEffect(() => {
    if (recordedBlob) transcribe(recordedBlob, "recording.webm");
  }, [recordedBlob]);

  // File upload
  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (f) {
      setUploadedFile(f);
      setSttResult(null);
      setSttError(null);
    }
  };

  const transcribeFile = () => {
    if (uploadedFile) transcribe(uploadedFile, uploadedFile.name);
  };

  // ── TTS ────────────────────────────────────
  const generateSpeech = async () => {
    if (!ttsText.trim()) return;
    setTtsLoading(true);
    setTtsError(null);
    setTtsAudioUrl(null);
    setIsPlayingTTS(false);
    try {
      const form = new FormData();
      form.append("text", ttsText);
      form.append("language", ttsLanguage);
      form.append("slow", ttsSlow);

      const res = await fetch(`${API_BASE}/tts`, { method: "POST", body: form });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "TTS generation failed");
      }
      const audioBlob = await res.blob();
      const url = URL.createObjectURL(audioBlob);
      setTtsAudioUrl(url);
    } catch (e) {
      setTtsError(e.message);
    } finally {
      setTtsLoading(false);
    }
  };

  const playTTS = () => {
    if (!ttsAudioRef.current) return;
    if (isPlayingTTS) {
      ttsAudioRef.current.pause();
      setIsPlayingTTS(false);
    } else {
      ttsAudioRef.current.play();
      setIsPlayingTTS(true);
    }
  };

  // Copy transcribed text to TTS
  const useInTTS = () => {
    if (sttResult?.text) setTtsText(sttResult.text);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        :root {
          --bg: #050a14;
          --surface: #0d1826;
          --surface2: #111f33;
          --border: #1e3050;
          --cyan: #22d3ee;
          --cyan-dim: #0e7490;
          --amber: #f59e0b;
          --green: #34d399;
          --red: #f87171;
          --text: #e2e8f0;
          --text-dim: #64748b;
          --text-muted: #334155;
          --font: 'Syne', sans-serif;
          --mono: 'JetBrains Mono', monospace;
        }

        body {
          background: var(--bg);
          color: var(--text);
          font-family: var(--font);
          min-height: 100vh;
          overflow-x: hidden;
        }

        /* BG Grid */
        body::before {
          content: '';
          position: fixed;
          inset: 0;
          background-image: 
            linear-gradient(var(--border) 1px, transparent 1px),
            linear-gradient(90deg, var(--border) 1px, transparent 1px);
          background-size: 40px 40px;
          opacity: 0.3;
          pointer-events: none;
          z-index: 0;
        }

        .app-wrapper {
          position: relative;
          z-index: 1;
          max-width: 1100px;
          margin: 0 auto;
          padding: 40px 24px 80px;
        }

        /* HEADER */
        .header {
          text-align: center;
          margin-bottom: 56px;
        }
        .header-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(34,211,238,0.08);
          border: 1px solid var(--cyan-dim);
          border-radius: 100px;
          padding: 4px 16px;
          font-size: 11px;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          color: var(--cyan);
          margin-bottom: 20px;
          font-family: var(--mono);
        }
        .header h1 {
          font-size: clamp(2.2rem, 5vw, 4rem);
          font-weight: 800;
          line-height: 1.1;
          background: linear-gradient(135deg, #fff 0%, var(--cyan) 50%, var(--amber) 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          margin-bottom: 12px;
        }
        .header p {
          color: var(--text-dim);
          font-size: 1rem;
          max-width: 500px;
          margin: 0 auto;
          line-height: 1.6;
        }

        /* PANEL GRID */
        .panel-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          margin-bottom: 24px;
        }
        @media(max-width: 760px) {
          .panel-grid { grid-template-columns: 1fr; }
        }

        .panel {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 28px;
          position: relative;
          overflow: hidden;
        }
        .panel::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 2px;
          background: linear-gradient(90deg, transparent, var(--accent-color, var(--cyan)), transparent);
        }
        .panel.stt { --accent-color: var(--cyan); }
        .panel.tts { --accent-color: var(--amber); }

        .panel-header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 24px;
        }
        .panel-icon {
          width: 40px; height: 40px;
          border-radius: 10px;
          display: flex; align-items: center; justify-content: center;
          font-size: 18px;
          flex-shrink: 0;
        }
        .stt .panel-icon { background: rgba(34,211,238,0.12); }
        .tts .panel-icon { background: rgba(245,158,11,0.12); }

        .panel-title { font-size: 1.1rem; font-weight: 700; }
        .panel-subtitle { font-size: 0.78rem; color: var(--text-dim); margin-top: 2px; }

        /* CONTROLS */
        .control-row {
          display: flex;
          gap: 10px;
          margin-bottom: 16px;
          flex-wrap: wrap;
        }

        select, input[type="file"] {
          background: var(--surface2);
          border: 1px solid var(--border);
          border-radius: 8px;
          color: var(--text);
          font-family: var(--font);
          font-size: 0.82rem;
          padding: 8px 12px;
          cursor: pointer;
          outline: none;
          transition: border-color 0.2s;
          flex: 1;
          min-width: 120px;
        }
        select:focus { border-color: var(--cyan); }

        .toggle-group {
          display: flex;
          background: var(--surface2);
          border: 1px solid var(--border);
          border-radius: 8px;
          overflow: hidden;
        }
        .toggle-group button {
          flex: 1;
          padding: 8px 14px;
          border: none;
          background: transparent;
          color: var(--text-dim);
          font-family: var(--font);
          font-size: 0.8rem;
          cursor: pointer;
          transition: all 0.2s;
        }
        .toggle-group button.active {
          background: var(--cyan-dim);
          color: var(--cyan);
        }

        /* RECORD BUTTON */
        .record-section {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          padding: 24px 0;
        }

        .record-btn {
          width: 80px; height: 80px;
          border-radius: 50%;
          border: 3px solid var(--cyan);
          background: transparent;
          cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          font-size: 28px;
          transition: all 0.2s;
          position: relative;
        }
        .record-btn::before {
          content: '';
          position: absolute;
          inset: -8px;
          border-radius: 50%;
          border: 2px solid rgba(34,211,238,0.2);
        }
        .record-btn.recording {
          border-color: var(--red);
          animation: pulse-ring 1.2s ease-out infinite;
        }
        .record-btn.recording::before { border-color: rgba(248,113,113,0.3); }

        @keyframes pulse-ring {
          0% { box-shadow: 0 0 0 0 rgba(248,113,113,0.4); }
          70% { box-shadow: 0 0 0 20px rgba(248,113,113,0); }
          100% { box-shadow: 0 0 0 0 rgba(248,113,113,0); }
        }

        .record-btn:hover:not(.recording) {
          background: rgba(34,211,238,0.08);
          transform: scale(1.05);
        }
        .record-label {
          font-size: 0.8rem;
          color: var(--text-dim);
          font-family: var(--mono);
          letter-spacing: 0.05em;
        }
        .record-label.active { color: var(--red); }

        /* DIVIDER */
        .or-divider {
          display: flex;
          align-items: center;
          gap: 12px;
          color: var(--text-muted);
          font-size: 0.75rem;
          margin: 8px 0;
          font-family: var(--mono);
        }
        .or-divider::before, .or-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: var(--border);
        }

        /* UPLOAD */
        .upload-area {
          border: 2px dashed var(--border);
          border-radius: 12px;
          padding: 20px;
          text-align: center;
          cursor: pointer;
          transition: all 0.2s;
          color: var(--text-dim);
          font-size: 0.85rem;
        }
        .upload-area:hover {
          border-color: var(--cyan-dim);
          background: rgba(34,211,238,0.03);
        }
        .upload-area input { display: none; }
        .upload-file-name {
          margin-top: 8px;
          font-size: 0.78rem;
          color: var(--cyan);
          font-family: var(--mono);
        }

        /* ACTION BUTTON */
        .action-btn {
          width: 100%;
          padding: 12px 20px;
          border-radius: 10px;
          border: none;
          font-family: var(--font);
          font-size: 0.9rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 16px;
          letter-spacing: 0.03em;
        }
        .action-btn.cyan {
          background: var(--cyan);
          color: var(--bg);
        }
        .action-btn.cyan:hover { background: #67e8f9; transform: translateY(-1px); }
        .action-btn.amber {
          background: var(--amber);
          color: var(--bg);
        }
        .action-btn.amber:hover { background: #fcd34d; transform: translateY(-1px); }
        .action-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
          transform: none !important;
        }

        /* RESULT */
        .result-card {
          background: var(--surface2);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 20px;
          margin-top: 20px;
        }
        .result-lang {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(52,211,153,0.1);
          border: 1px solid rgba(52,211,153,0.3);
          border-radius: 100px;
          padding: 2px 10px;
          font-size: 0.72rem;
          font-family: var(--mono);
          color: var(--green);
          margin-bottom: 10px;
        }
        .result-text {
          font-size: 0.95rem;
          line-height: 1.7;
          color: var(--text);
        }

        /* METRICS */
        .metrics-row {
          display: flex;
          gap: 10px;
          margin-top: 16px;
          flex-wrap: wrap;
        }
        .metric-badge {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 8px;
          padding: 8px 14px;
          display: flex;
          flex-direction: column;
          align-items: center;
          min-width: 70px;
          flex: 1;
        }
        .metric-value {
          font-family: var(--mono);
          font-size: 1rem;
          font-weight: 700;
          color: var(--cyan);
        }
        .metric-unit {
          font-family: var(--mono);
          font-size: 0.65rem;
          color: var(--text-dim);
        }
        .metric-label {
          font-size: 0.68rem;
          color: var(--text-muted);
          margin-top: 2px;
          text-align: center;
        }

        /* COPY BTN */
        .use-in-tts-btn {
          background: rgba(245,158,11,0.1);
          border: 1px solid rgba(245,158,11,0.3);
          border-radius: 8px;
          color: var(--amber);
          font-family: var(--mono);
          font-size: 0.75rem;
          padding: 6px 12px;
          cursor: pointer;
          margin-top: 12px;
          transition: all 0.2s;
        }
        .use-in-tts-btn:hover {
          background: rgba(245,158,11,0.2);
        }

        /* TTS TEXT AREA */
        textarea {
          width: 100%;
          background: var(--surface2);
          border: 1px solid var(--border);
          border-radius: 10px;
          color: var(--text);
          font-family: var(--mono);
          font-size: 0.85rem;
          line-height: 1.6;
          padding: 14px;
          resize: vertical;
          outline: none;
          min-height: 130px;
          transition: border-color 0.2s;
        }
        textarea:focus { border-color: var(--amber); }
        textarea::placeholder { color: var(--text-muted); }

        .char-count {
          text-align: right;
          font-size: 0.72rem;
          color: var(--text-muted);
          font-family: var(--mono);
          margin-top: 4px;
        }

        /* SLOW TOGGLE */
        .slow-toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          font-size: 0.82rem;
          color: var(--text-dim);
          user-select: none;
        }
        .slow-toggle input { display: none; }
        .toggle-track {
          width: 36px; height: 20px;
          background: var(--surface2);
          border: 1px solid var(--border);
          border-radius: 100px;
          position: relative;
          transition: background 0.2s;
        }
        .slow-toggle input:checked + .toggle-track {
          background: rgba(245,158,11,0.3);
          border-color: var(--amber);
        }
        .toggle-thumb {
          width: 14px; height: 14px;
          background: var(--text-dim);
          border-radius: 50%;
          position: absolute;
          top: 2px; left: 2px;
          transition: transform 0.2s, background 0.2s;
        }
        .slow-toggle input:checked ~ .toggle-track .toggle-thumb,
        .slow-toggle input:checked + .toggle-track .toggle-thumb {
          transform: translateX(16px);
          background: var(--amber);
        }

        /* AUDIO PLAYER */
        .audio-player {
          background: var(--surface2);
          border: 1px solid var(--border);
          border-radius: 12px;
          padding: 16px 20px;
          margin-top: 16px;
          display: flex;
          align-items: center;
          gap: 16px;
        }
        .play-btn {
          width: 44px; height: 44px;
          border-radius: 50%;
          background: var(--amber);
          border: none;
          color: var(--bg);
          font-size: 18px;
          cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
          transition: all 0.2s;
        }
        .play-btn:hover { background: #fcd34d; transform: scale(1.05); }
        .play-btn.playing { background: var(--green); }
        .audio-label {
          flex: 1;
          font-size: 0.8rem;
          color: var(--text-dim);
          font-family: var(--mono);
        }
        .download-btn {
          background: transparent;
          border: 1px solid var(--border);
          border-radius: 8px;
          color: var(--text-dim);
          font-size: 0.75rem;
          padding: 6px 12px;
          cursor: pointer;
          text-decoration: none;
          font-family: var(--font);
          transition: all 0.2s;
          display: flex; align-items: center; gap: 4px;
        }
        .download-btn:hover {
          border-color: var(--amber);
          color: var(--amber);
        }

        /* ERROR */
        .error-box {
          background: rgba(248,113,113,0.08);
          border: 1px solid rgba(248,113,113,0.3);
          border-radius: 10px;
          padding: 12px 16px;
          color: var(--red);
          font-size: 0.82rem;
          margin-top: 14px;
          font-family: var(--mono);
        }

        /* LOADING */
        .loading-bar {
          height: 3px;
          background: linear-gradient(90deg, var(--cyan), var(--amber), var(--cyan));
          background-size: 200% 100%;
          border-radius: 2px;
          animation: shimmer 1.5s infinite linear;
          margin-top: 14px;
        }
        @keyframes shimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }

        /* SEGMENTS */
        .segment-timeline { margin-top: 16px; }
        .segment-title {
          font-size: 0.72rem;
          color: var(--text-muted);
          font-family: var(--mono);
          letter-spacing: 0.1em;
          text-transform: uppercase;
          margin-bottom: 8px;
        }
        .segments-scroll {
          max-height: 140px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .segments-scroll::-webkit-scrollbar { width: 4px; }
        .segments-scroll::-webkit-scrollbar-track { background: transparent; }
        .segments-scroll::-webkit-scrollbar-thumb { background: var(--border); border-radius: 2px; }
        .segment-item {
          display: flex;
          gap: 10px;
          align-items: baseline;
          font-size: 0.78rem;
        }
        .seg-time {
          font-family: var(--mono);
          color: var(--cyan);
          font-size: 0.7rem;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .seg-text { color: var(--text-dim); line-height: 1.4; }

        /* FOOTER */
        .footer {
          text-align: center;
          margin-top: 64px;
          color: var(--text-muted);
          font-size: 0.75rem;
          font-family: var(--mono);
        }
        .footer span { color: var(--cyan); }
      `}</style>

      <div className="app-wrapper">
        {/* HEADER */}
        <header className="header">
          <div className="header-eyebrow">
            <span>🎙</span>
            ML-Powered Audio Intelligence
          </div>
          <h1>Voice Studio</h1>
          <p>Real-time Speech-to-Text transcription and Text-to-Speech synthesis powered by OpenAI Whisper & gTTS</p>
        </header>

        {/* MAIN PANELS */}
        <div className="panel-grid">
          {/* ───── STT PANEL ───── */}
          <div className="panel stt">
            <div className="panel-header">
              <div className="panel-icon">🎙</div>
              <div>
                <div className="panel-title">Speech → Text</div>
                <div className="panel-subtitle">Powered by OpenAI Whisper</div>
              </div>
            </div>

            {/* Options */}
            <div className="control-row">
              <select value={sttLanguage} onChange={e => setSttLanguage(e.target.value)}>
                {Object.entries(LANGUAGES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <div className="toggle-group">
                <button className={sttTask === "transcribe" ? "active" : ""} onClick={() => setSttTask("transcribe")}>
                  Transcribe
                </button>
                <button className={sttTask === "translate" ? "active" : ""} onClick={() => setSttTask("translate")}>
                  Translate
                </button>
              </div>
            </div>

            {/* Waveform */}
            <WaveformVisualizer isActive={isRecording} analyser={analyser} />

            {/* Record Button */}
            <div className="record-section">
              <button
                className={`record-btn ${isRecording ? "recording" : ""}`}
                onClick={isRecording ? stopRecording : startRecording}
                title={isRecording ? "Stop Recording" : "Start Recording"}
              >
                {isRecording ? "⏹" : "🎤"}
              </button>
              <span className={`record-label ${isRecording ? "active" : ""}`}>
                {isRecording ? "● RECORDING — click to stop" : "CLICK TO RECORD"}
              </span>
            </div>

            {/* File Upload */}
            <div className="or-divider">OR UPLOAD FILE</div>
            <label className="upload-area">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,video/webm"
                onChange={handleFileChange}
              />
              <div>📁 Drop or click to upload audio</div>
              <div style={{ fontSize: "0.72rem", marginTop: 4, color: "var(--text-muted)" }}>
                WAV · MP3 · M4A · OGG · FLAC · WebM
              </div>
              {uploadedFile && (
                <div className="upload-file-name">✓ {uploadedFile.name}</div>
              )}
            </label>

            {uploadedFile && (
              <button
                className="action-btn cyan"
                onClick={transcribeFile}
                disabled={sttLoading}
              >
                {sttLoading ? "⏳ Transcribing..." : "⚡ Transcribe File"}
              </button>
            )}

            {sttLoading && <div className="loading-bar" />}
            {sttError && <div className="error-box">⚠ {sttError}</div>}

            {sttResult && (
              <div className="result-card">
                <div className="result-lang">
                  🌐 {sttResult.language?.toUpperCase() || "?"}
                </div>
                <div className="result-text">{sttResult.text || "(empty)"}</div>

                {sttResult.metrics && (
                  <div className="metrics-row">
                    <MetricBadge
                      label="Processing"
                      value={sttResult.metrics.processing_time_seconds}
                      unit="s"
                    />
                    <MetricBadge
                      label="Duration"
                      value={sttResult.metrics.audio_duration_seconds}
                      unit="s"
                    />
                    <MetricBadge
                      label="RTF"
                      value={sttResult.metrics.real_time_factor}
                      unit="×"
                    />
                    <MetricBadge
                      label="Model"
                      value={sttResult.metrics.model_size}
                      unit=""
                    />
                  </div>
                )}

                <SegmentTimeline segments={sttResult.segments} />

                <button className="use-in-tts-btn" onClick={useInTTS}>
                  → Use in TTS ↓
                </button>
              </div>
            )}
          </div>

          {/* ───── TTS PANEL ───── */}
          <div className="panel tts">
            <div className="panel-header">
              <div className="panel-icon">🔊</div>
              <div>
                <div className="panel-title">Text → Speech</div>
                <div className="panel-subtitle">Powered by Google TTS</div>
              </div>
            </div>

            <div className="control-row">
              <select value={ttsLanguage} onChange={e => setTtsLanguage(e.target.value)}>
                {Object.entries(TTS_LANGUAGES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <label className="slow-toggle">
                <input
                  type="checkbox"
                  checked={ttsSlow}
                  onChange={e => setTtsSlow(e.target.checked)}
                />
                <div className="toggle-track">
                  <div className="toggle-thumb" />
                </div>
                Slow
              </label>
            </div>

            <textarea
              value={ttsText}
              onChange={e => setTtsText(e.target.value.slice(0, 5000))}
              placeholder="Type or paste text here to synthesize speech…"
            />
            <div className="char-count">{ttsText.length} / 5000</div>

            <button
              className="action-btn amber"
              onClick={generateSpeech}
              disabled={ttsLoading || !ttsText.trim()}
            >
              {ttsLoading ? "⏳ Generating..." : "🔊 Generate Speech"}
            </button>

            {ttsLoading && <div className="loading-bar" style={{ background: "linear-gradient(90deg, var(--amber), var(--cyan), var(--amber))", backgroundSize: "200% 100%" }} />}
            {ttsError && <div className="error-box">⚠ {ttsError}</div>}

            {ttsAudioUrl && (
              <>
                <audio
                  ref={ttsAudioRef}
                  src={ttsAudioUrl}
                  onEnded={() => setIsPlayingTTS(false)}
                  style={{ display: "none" }}
                />
                <div className="audio-player">
                  <button
                    className={`play-btn ${isPlayingTTS ? "playing" : ""}`}
                    onClick={playTTS}
                  >
                    {isPlayingTTS ? "⏸" : "▶"}
                  </button>
                  <div className="audio-label">
                    {isPlayingTTS ? "Playing..." : "Ready to play"}<br />
                    <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>
                      {TTS_LANGUAGES[ttsLanguage]} · {ttsSlow ? "Slow" : "Normal"} speed
                    </span>
                  </div>
                  <a
                    href={ttsAudioUrl}
                    download="tts_output.mp3"
                    className="download-btn"
                  >
                    ↓ MP3
                  </a>
                </div>
              </>
            )}

            {/* Quick test phrases */}
            <div style={{ marginTop: 20 }}>
              <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", fontFamily: "var(--mono)", marginBottom: 8, letterSpacing: "0.08em" }}>
                QUICK EXAMPLES
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {[
                  "The quick brown fox jumps over the lazy dog.",
                  "Artificial intelligence is transforming the way we interact with technology.",
                  "Welcome to our voice-powered application. How can I assist you today?",
                ].map((phrase, i) => (
                  <button
                    key={i}
                    onClick={() => setTtsText(phrase)}
                    style={{
                      background: "var(--surface2)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      color: "var(--text-dim)",
                      fontSize: "0.78rem",
                      padding: "8px 12px",
                      cursor: "pointer",
                      textAlign: "left",
                      fontFamily: "var(--font)",
                      transition: "all 0.15s",
                    }}
                    onMouseEnter={e => e.target.style.borderColor = "var(--amber)"}
                    onMouseLeave={e => e.target.style.borderColor = "var(--border)"}
                  >
                    {phrase.length > 60 ? phrase.slice(0, 60) + "…" : phrase}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* INFO ROW */}
        <div style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 16,
          padding: "24px 28px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 24,
        }}>
          {[
            { icon: "🧠", title: "OpenAI Whisper", desc: "State-of-the-art multilingual ASR model with 99+ language support" },
            { icon: "📊", title: "WER Metrics", desc: "Real-time tracking of Word Error Rate, RTF, and processing latency" },
            { icon: "🌍", title: "20+ Languages", desc: "Transcribe and synthesize speech in dozens of world languages" },
            { icon: "⚡", title: "Real-time", desc: "Streamed audio processing with low-latency transcription pipeline" },
          ].map((item, i) => (
            <div key={i}>
              <div style={{ fontSize: 24, marginBottom: 8 }}>{item.icon}</div>
              <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: 4 }}>{item.title}</div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-dim)", lineHeight: 1.5 }}>{item.desc}</div>
            </div>
          ))}
        </div>

        <div className="footer">
          Built with <span>Whisper + gTTS + FastAPI</span> · Voice Studio v1.0
        </div>
      </div>
    </>
  );
}
