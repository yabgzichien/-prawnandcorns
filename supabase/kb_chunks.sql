-- Campus knowledge search: one row per passage of a public XMUM page, with its Gemini embedding.
-- The app reads passage text from web/knowledge/index.json; this table only answers "which passages are closest".
-- Only kb:embed (service role, run on a developer machine) writes. See docs/superpowers/specs/2026-12-08-campus-knowledge-rag-design.md, section 6.2.
create extension if not exists vector;

create table if not exists public.kb_chunks (
  id         text not null check (char_length(id) <= 120),
  doc_id     text not null check (char_length(doc_id) <= 100),
  version    text not null check (char_length(version) <= 32),
  content    text not null,
  embedding  vector(768) not null,
  created_at timestamptz not null default now(),
  primary key (id, version)
);
create index if not exists kb_chunks_embedding_idx on public.kb_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists kb_chunks_version_idx on public.kb_chunks (version);

alter table public.kb_chunks enable row level security;
drop policy if exists kb_read on public.kb_chunks;
create policy kb_read on public.kb_chunks for select to anon using (true);
grant select on public.kb_chunks to anon;
-- Newer projects do not grant new tables to service_role, which kb-embed uses to write.
grant select, insert, update, delete on public.kb_chunks to service_role;

create or replace function public.match_kb_chunks(query_embedding vector(768), match_version text, match_count int default 20)
returns table (id text, similarity float)
language sql stable
as $$
  select c.id, 1 - (c.embedding <=> query_embedding) as similarity
  from public.kb_chunks c
  where c.version = match_version
  order by c.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 50);
$$;
grant execute on function public.match_kb_chunks(vector, text, int) to anon;
