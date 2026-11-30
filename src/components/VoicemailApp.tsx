"use client";

import { useEffect, useRef, useState, useTransition } from "react";

type VoiceMessage = {
  id: string;
  durationMs: number;
  mimeType: string;
  createdAt: string;
};

type Status = "idle" | "loading" | "error";

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat("he-IL", {
      timeZone: "Asia/Jerusalem",
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function VoicemailApp() {
  const [messages, setMessages] = useState<VoiceMessage[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  async function loadMessages() {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/messages", { cache: "no-store" });
      if (!res.ok) throw new Error("load_failed");
      const data = (await res.json()) as { messages: VoiceMessage[] };
      setMessages(data.messages);
      setStatus("idle");
    } catch {
      setStatus("error");
      setError("לא הצלחתי לטעון את ההודעות. נסו שוב.");
    }
  }

  useEffect(() => {
    void loadMessages();
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      audioRef.current?.pause();
    };
  }, []);

  function stopTimer() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const durationMs = Date.now() - startedAtRef.current;
        void uploadRecording(blob, durationMs);
      };

      mediaRecorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      setRecording(true);
      recorder.start();
      timerRef.current = window.setInterval(() => {
        setElapsedMs(Date.now() - startedAtRef.current);
      }, 200);
    } catch {
      setError("צריך לאשר גישה למיקרופון כדי להקליט.");
    }
  }

  function stopRecording() {
    stopTimer();
    setRecording(false);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    mediaRecorderRef.current = null;
  }

  async function uploadRecording(blob: Blob, durationMs: number) {
    if (durationMs < 200) {
      setError("ההקלטה קצרה מדי.");
      return;
    }
    const form = new FormData();
    form.append("audio", blob, "message.webm");
    form.append("durationMs", String(durationMs));
    startTransition(async () => {
      try {
        const res = await fetch("/api/messages", { method: "POST", body: form });
        if (!res.ok) throw new Error("upload_failed");
        const data = (await res.json()) as { message: VoiceMessage };
        setMessages((prev) => [data.message, ...prev]);
        setStatus("idle");
      } catch {
        setError("שמירת ההודעה נכשלה. נסו שוב.");
      }
    });
  }

  async function playMessage(message: VoiceMessage) {
    setError(null);
    try {
      if (playingId === message.id) {
        audioRef.current?.pause();
        setPlayingId(null);
        return;
      }
      const res = await fetch(`/api/messages/${message.id}`, { cache: "no-store" });
      if (!res.ok) throw new Error("play_failed");
      const blob = await res.blob();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      if (!audioRef.current) audioRef.current = new Audio();
      const audio = audioRef.current;
      audio.src = url;
      audio.onended = () => setPlayingId(null);
      await audio.play();
      setPlayingId(message.id);
    } catch {
      setError("לא הצלחתי להשמיע את ההודעה.");
      setPlayingId(null);
    }
  }

  async function deleteMessage(id: string) {
    setError(null);
    if (playingId === id) {
      audioRef.current?.pause();
      setPlayingId(null);
    }
    startTransition(async () => {
      try {
        const res = await fetch(`/api/messages/${id}`, { method: "DELETE" });
        if (!res.ok && res.status !== 204) throw new Error("delete_failed");
        setMessages((prev) => prev.filter((m) => m.id !== id));
      } catch {
        setError("מחיקת ההודעה נכשלה.");
      }
    });
  }

  return (
    <div className="mailbox">
      <header className="hero">
        <p className="brand">משיבון</p>
        <h1 className="headline">התא הקולי הפרטי שלך</h1>
        <p className="lede">הקליטו הודעה, האזינו כשנוח, ומחקו כשסיימתם.</p>
      </header>

      <section className="recorder" aria-label="הקלטה">
        <button
          type="button"
          className={`mic ${recording ? "is-live" : ""}`}
          onClick={() => (recording ? stopRecording() : void startRecording())}
          aria-pressed={recording}
        >
          <span className="mic-ring" aria-hidden="true" />
          <span className="mic-core" aria-hidden="true" />
          <span className="mic-label">
            {recording ? "עצרו הקלטה" : "הקליטו הודעה"}
          </span>
        </button>
        <p className="timer" aria-live="polite">
          {recording ? formatDuration(elapsedMs) : "עד שתי דקות להודעה"}
        </p>
      </section>

      {(error || status === "error") && (
        <p className="banner" role="alert">
          {error ?? "משהו השתבש."}
          <button type="button" onClick={() => void loadMessages()}>
            נסו שוב
          </button>
        </p>
      )}

      <section className="inbox" aria-label="הודעות קוליות">
        <div className="inbox-head">
          <h2>הודעות</h2>
          <span>{messages.length}</span>
        </div>

        {status === "loading" && messages.length === 0 ? (
          <p className="empty">טוען את התא הקולי…</p>
        ) : messages.length === 0 ? (
          <p className="empty">עדיין אין הודעות. לחצו על המיקרופון והשאירו את הראשונה.</p>
        ) : (
          <ul className="list">
            {messages.map((message, index) => (
              <li
                key={message.id}
                className={`item ${playingId === message.id ? "is-playing" : ""}`}
                style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
              >
                <button
                  type="button"
                  className="play"
                  onClick={() => void playMessage(message)}
                  aria-label={
                    playingId === message.id ? "עצרו השמעה" : "השמיעו הודעה"
                  }
                >
                  {playingId === message.id ? "❚❚" : "▶"}
                </button>
                <div className="meta">
                  <strong>{formatDuration(message.durationMs)}</strong>
                  <span>{formatWhen(message.createdAt)}</span>
                </div>
                <button
                  type="button"
                  className="trash"
                  onClick={() => void deleteMessage(message.id)}
                  disabled={pending}
                  aria-label="מחקו הודעה"
                >
                  מחקו
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
