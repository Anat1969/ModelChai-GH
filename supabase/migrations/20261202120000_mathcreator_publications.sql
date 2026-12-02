-- Published project articles (DECISIONS.md 159): a frozen copy of a project's exhibition article, open to anyone
-- with no account at a fixed link. Publishing is the owner's approval; only the owner writes or removes it.
create table public.mathcreator_publications (
  id text primary key check (id ~ '^[a-z0-9-]{6,64}$'),
  project_id uuid not null unique references public.mathcreator_projects(id) on delete cascade,
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  -- The article as the reader sees it: sections, paragraphs, figures with public image paths. No gaps.
  article jsonb not null,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mathcreator_publications_published_idx on public.mathcreator_publications (published_at desc);

alter table public.mathcreator_publications enable row level security;
create policy mathcreator_publications_read on public.mathcreator_publications
  for select to anon, authenticated
  using (true);
create policy mathcreator_publications_insert on public.mathcreator_publications
  for insert to authenticated
  with check (owner = (select auth.uid()) and exists (select 1 from public.mathcreator_projects p where p.id = project_id and p.owner = (select auth.uid())));
create policy mathcreator_publications_update on public.mathcreator_publications
  for update to authenticated
  using (owner = (select auth.uid()))
  with check (owner = (select auth.uid()));
create policy mathcreator_publications_delete on public.mathcreator_publications
  for delete to authenticated
  using (owner = (select auth.uid()));

-- The published articles' images: public to read, written only into the owner's own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mathcreator-public', 'mathcreator-public', true, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy mathcreator_public_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'mathcreator-public' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy mathcreator_public_files_update on storage.objects
  for update to authenticated
  using (bucket_id = 'mathcreator-public' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy mathcreator_public_files_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'mathcreator-public' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Upsert and remove read the object first; the owner sees their own folder (readers use the public link).
create policy mathcreator_public_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'mathcreator-public' and (storage.foldername(name))[1] = (select auth.uid())::text);
