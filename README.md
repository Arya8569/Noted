# NOTED.

> **A quiet, warm minimalist reading companion** to track your bookshelf, capture physical book pages, and build a personal vocabulary bank — powered by Next.js and Supabase.

![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Storage-3ECF8E?style=flat-square&logo=supabase)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss)

---

## ✨ Features

### 📚 Bookshelf & Live Progress
- **Editorial Bookshelf:** Filter smoothly by reading status (`Reading`, `Completed`, `Wishlist`), search by title/author, or browse 4-column **Book Categories** (`Completed`, `Non-Fiction`, `Tech & Design`, `Classics`).
- **Smart Book Lookup:** Add books via the **Google Books API** with automatic fallback to **Open Library** (plus in-memory query caching and full manual entry/editing).
- **Live Page Stepper & Completion Prompt:** Increment or type `current_page` right on any book card or inside the Book Detail Workspace, with automatic percentage recalculation and a one-click prompt to mark the book completed when you reach the final page.

### 📸 Captured Pages
- **Snap / Upload Flow:** Capture physical book pages directly from mobile cameras (`capture="environment"`) or file picker, with optional `page_number` and margin `note`.
- **Client-Side Compression:** Compresses photos in the browser (`maxSizeMB: 0.4`, `maxWidthOrHeight: 1400`) via `browser-image-compression` before uploading to the public `book-pages` Supabase Storage bucket.
- **Gallery & Zoomable Lightbox:** Browse captures per book or globally across your entire library, and inspect small print with wheel/double-click zoom and drag-to-pan.

### 📖 Meanings & Vocabulary Bank
- **Auto-Lookup on Enter:** Type an unfamiliar word in the sticky lookup bar and press `Enter` to query the Free Dictionary API (`dictionaryapi.dev`), extracting phonetics, pronunciation audio, part of speech, primary definition, and example sentence.
- **Duplicate Protection:** Enforced both client-side (scrolls to & highlights the existing card) and in PostgreSQL via a case-insensitive unique index on `(book_id, lower(word))`.
- **Flashcard Mode & Audio:** Toggle Flashcard Mode to quiz yourself by hiding definitions until clicked, play dictionary pronunciation audio, or review words across every book in the global **Vocabulary Bank**.

### 📱 Desktop & Mobile Ergonomics
- **Desktop Split Scroll:** Fixed, non-scrolling sidebar paired with an independently scrolling main reading workspace.
- **Mobile-First Experience:** Thumb-friendly bottom tab bar, bottom-sheet **Add Book** modal, touch-sized controls, and `16px` mobile inputs to prevent iOS auto-zoom.

---

## 🛠️ Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 16 (App Router), React 19, TypeScript |
| **Styling** | Tailwind CSS v4, custom editorial theme tokens (`#EAE4D7`, `#1C3B3A`, `#F2643D`) |
| **Database & Storage** | Supabase (PostgreSQL + `book-pages` Storage bucket) |
| **Book & Word APIs** | Google Books API, Open Library Search API, Free Dictionary API |
| **Media** | `browser-image-compression` |

---

## 📁 Project Structure

```text
book-tracker-ui-design/
├── app/
│   ├── globals.css                    # Theme tokens, responsive desktop/mobile layout
│   ├── layout.tsx                     # Root layout & mobile viewport configuration
│   └── page.tsx                       # Entry page
├── components/
│   ├── add-book-modal.tsx             # Google Books + Open Library lookup & manual form
│   ├── book-library.tsx               # Main dashboard, sidebar, filters & global views
│   ├── captured-pages-tab.tsx         # Page compression, upload & capture gallery
│   ├── meanings-tab.tsx               # Dictionary auto-lookup, flashcards & audio
│   └── page-capture-lightbox.tsx      # Zoomable/pannable full-screen page viewer
├── src/
│   ├── lib/supabase.ts                # Typed Supabase client & Database schema types
│   └── services/libraryService.ts     # Books, captures, storage & vocab data helpers
├── supabase/
│   └── schema.sql                     # Tables, indexes, RLS policies & storage bucket SQL
└── .env.example                       # Environment variable template
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js** 20+
- **Corepack / pnpm** (`corepack enable`)
- A **Supabase** project

### 2. Install Dependencies
```bash
git clone https://github.com/Arya8569/Noted.git
cd Noted
corepack pnpm install
```

### 3. Set Up Supabase
1. Open your **Supabase Dashboard → SQL Editor**.
2. Copy and run the full script in [`supabase/schema.sql`](./supabase/schema.sql).
   - Creates `books`, `page_captures`, and `vocab_bank` tables with cascade deletes and `(book_id, lower(word))` uniqueness.
   - Grants table privileges and configures RLS policies.
   - Creates and configures the public `book-pages` storage bucket (`10 MB` limit, image MIME types) and its storage policies.

### 4. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase project details:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here

# Server-only / CLI configuration (never prefix with NEXT_PUBLIC_)
SUPABASE_PROJECT_REF=your-project-ref
DATABASE_URL=postgresql://postgres:[YOUR-DATABASE-PASSWORD]@db.your-project-ref.supabase.co:5432/postgres
```

> **Security Note:** `.env.local` is ignored by `.gitignore` and never committed to Git. Never expose `DATABASE_URL` or service-role keys with a `NEXT_PUBLIC_` prefix.

### 5. Run the App
```bash
corepack pnpm dev
```

Open **http://localhost:3000** in your browser (or use the `Network` URL printed by Next.js to test directly on your phone over Wi-Fi).

---

## 📦 Production Build

```bash
corepack pnpm build
corepack pnpm start
```
