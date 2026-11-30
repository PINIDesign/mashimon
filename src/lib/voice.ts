export type VoiceMessageRow = {
  id: string;
  owner_sub: string;
  stage: string;
  duration_ms: number;
  mime_type: string;
  audio: Buffer | Uint8Array | string;
  created_at: string | Date;
};

export type VoiceMessageMeta = {
  id: string;
  durationMs: number;
  mimeType: string;
  createdAt: string;
};

export const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
export const MAX_DURATION_MS = 2 * 60 * 1000;

export function toMeta(row: VoiceMessageRow): VoiceMessageMeta {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : new Date(row.created_at).toISOString();
  return {
    id: row.id,
    durationMs: Number(row.duration_ms) || 0,
    mimeType: row.mime_type,
    createdAt,
  };
}

export function asBuffer(audio: VoiceMessageRow["audio"]): Buffer {
  if (Buffer.isBuffer(audio)) return audio;
  if (audio instanceof Uint8Array) return Buffer.from(audio);
  if (typeof audio === "string") {
    if (audio.startsWith("\\x")) {
      return Buffer.from(audio.slice(2), "hex");
    }
    return Buffer.from(audio, "base64");
  }
  return Buffer.from(audio as ArrayBuffer);
}
