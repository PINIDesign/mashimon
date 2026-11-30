import { requireIdentity } from "../../../../../cursor/identity";
import { sql } from "../../../../lib/db";
import {
  asBuffer,
  type VoiceMessageRow,
} from "../../../../lib/voice";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const { id } = await params;
  if (!id) return Response.json({ error: "missing_id" }, { status: 400 });

  const rows = await sql<VoiceMessageRow>(
    `select id, mime_type, audio
     from voice_messages
     where id = $1 and owner_sub = $2 and stage = $3
     limit 1`,
    [id, identity.sub, identity.stage],
  );

  if (rows.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const row = rows[0];
  const body = new Uint8Array(asBuffer(row.audio));
  return new Response(body, {
    headers: {
      "content-type": row.mime_type,
      "content-length": String(body.byteLength),
      "cache-control": "private, no-store",
    },
  });
}

export async function DELETE(request: Request, { params }: Params) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const { id } = await params;
  if (!id) return Response.json({ error: "missing_id" }, { status: 400 });

  const rows = await sql<{ id: string }>(
    `delete from voice_messages
     where id = $1 and owner_sub = $2 and stage = $3
     returning id`,
    [id, identity.sub, identity.stage],
  );

  if (rows.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  return new Response(null, {
    status: 204,
    headers: { "cache-control": "private, no-store" },
  });
}
