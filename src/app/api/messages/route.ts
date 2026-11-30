import { requireIdentity } from "../../../../cursor/identity";
import { sql } from "../../../lib/db";
import {
  MAX_AUDIO_BYTES,
  MAX_DURATION_MS,
  toMeta,
  type VoiceMessageRow,
} from "../../../lib/voice";

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const rows = await sql<VoiceMessageRow>(
    `select id, owner_sub, stage, duration_ms, mime_type, created_at
     from voice_messages
     where owner_sub = $1 and stage = $2
     order by created_at desc`,
    [identity.sub, identity.stage],
  );

  return Response.json(
    { messages: rows.map(toMeta) },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const form = await request.formData();
  const file = form.get("audio");
  const durationRaw = form.get("durationMs");

  if (!(file instanceof File)) {
    return Response.json({ error: "missing_audio" }, { status: 400 });
  }
  if (file.size <= 0) {
    return Response.json({ error: "empty_audio" }, { status: 400 });
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return Response.json({ error: "audio_too_large" }, { status: 400 });
  }

  const durationMs = Number(durationRaw);
  if (!Number.isFinite(durationMs) || durationMs < 200 || durationMs > MAX_DURATION_MS) {
    return Response.json({ error: "invalid_duration" }, { status: 400 });
  }

  const mimeType = file.type || "audio/webm";
  if (!mimeType.startsWith("audio/")) {
    return Response.json({ error: "invalid_mime" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const rows = await sql<VoiceMessageRow>(
    `insert into voice_messages (owner_sub, stage, duration_ms, mime_type, audio)
     values ($1, $2, $3, $4, $5)
     returning id, owner_sub, stage, duration_ms, mime_type, created_at`,
    [identity.sub, identity.stage, Math.round(durationMs), mimeType, bytes],
  );

  return Response.json(
    { message: toMeta(rows[0]) },
    { status: 201, headers: { "cache-control": "private, no-store" } },
  );
}
