-- replaced by voice mailbox schema; kept filename sequence for local PGlite bootstrap
create table if not exists voice_messages (
  id uuid primary key default gen_random_uuid(),
  owner_sub text not null,
  stage text not null default 'production',
  duration_ms integer not null default 0,
  mime_type text not null,
  audio bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists voice_messages_owner_created_idx
  on voice_messages (owner_sub, stage, created_at desc);
