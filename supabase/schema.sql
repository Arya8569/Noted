-- ============================================================================
-- NOTED. Reading Companion App - Supabase PostgreSQL & Storage Schema
-- Run this script in the Supabase SQL Editor.
-- ============================================================================

-- 1. Extensions
create extension if not exists pgcrypto;

-- 2. Tables
-- ----------------------------------------------------------------------------
-- Books
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text,
  cover_url text,
  status text not null default 'reading' check (status in ('reading', 'completed', 'wishlist')),
  current_page integer not null default 0 check (current_page >= 0),
  total_pages integer not null default 0 check (total_pages >= 0),
  category text,
  created_at timestamptz not null default now()
);

-- Page Captures
create table if not exists public.page_captures (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  image_url text not null,
  page_number integer check (page_number is null or page_number >= 0),
  note text,
  created_at timestamptz not null default now()
);

-- Vocabulary Bank
create table if not exists public.vocab_bank (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  word text not null,
  phonetic text,
  audio_url text,
  part_of_speech text,
  definition text not null,
  example_sentence text,
  created_at timestamptz not null default now()
);

-- 3. Indexes
-- ----------------------------------------------------------------------------
-- Prevent duplicate words per book (case-insensitive)
create unique index if not exists vocab_bank_book_id_lower_word_idx
  on public.vocab_bank (book_id, lower(word));

create index if not exists books_status_idx
  on public.books (status);

create index if not exists books_created_at_idx
  on public.books (created_at desc);

create index if not exists page_captures_book_id_idx
  on public.page_captures (book_id, page_number);

create index if not exists vocab_bank_book_id_idx
  on public.vocab_bank (book_id, created_at desc);

-- 4. Privileges & Row Level Security (Tables)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table
  public.books,
  public.page_captures,
  public.vocab_bank
to anon, authenticated;

alter table public.books enable row level security;
alter table public.page_captures enable row level security;
alter table public.vocab_bank enable row level security;

-- Personal-library policies (allow anon & authenticated client access).
-- If you add Supabase Auth later, add a `user_id uuid references auth.users(id)`
-- column to each table and replace `using (true)` with `using (auth.uid() = user_id)`.
drop policy if exists "Allow full access to books" on public.books;
create policy "Allow full access to books"
  on public.books
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow full access to page_captures" on public.page_captures;
create policy "Allow full access to page_captures"
  on public.page_captures
  for all
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow full access to vocab_bank" on public.vocab_bank;
create policy "Allow full access to vocab_bank"
  on public.vocab_bank
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- 5. Storage Bucket & Policies (`book-pages`)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'book-pages',
  'book-pages',
  true,
  10485760, -- 10 MB per file
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read access for book-pages" on storage.objects;
create policy "Public read access for book-pages"
  on storage.objects
  for select
  to public
  using (bucket_id = 'book-pages');

drop policy if exists "Allow uploads to book-pages" on storage.objects;
create policy "Allow uploads to book-pages"
  on storage.objects
  for insert
  to anon, authenticated
  with check (bucket_id = 'book-pages');

drop policy if exists "Allow updates in book-pages" on storage.objects;
create policy "Allow updates in book-pages"
  on storage.objects
  for update
  to anon, authenticated
  using (bucket_id = 'book-pages')
  with check (bucket_id = 'book-pages');

drop policy if exists "Allow deletes from book-pages" on storage.objects;
create policy "Allow deletes from book-pages"
  on storage.objects
  for delete
  to anon, authenticated
  using (bucket_id = 'book-pages');
