import {
  BOOK_PAGES_BUCKET,
  getSupabaseClient,
  type BookStatus,
  type Database,
} from '../lib/supabase'

export type Book = Database['public']['Tables']['books']['Row']
export type NewBook = Database['public']['Tables']['books']['Insert']
export type BookUpdate = Database['public']['Tables']['books']['Update']

export type PageCapture = Database['public']['Tables']['page_captures']['Row']
export type NewPageCapture = Database['public']['Tables']['page_captures']['Insert']
export type PageCaptureUpdate = Database['public']['Tables']['page_captures']['Update']

export type VocabWord = Database['public']['Tables']['vocab_bank']['Row']
export type NewVocabWord = Database['public']['Tables']['vocab_bank']['Insert']
export type VocabWordUpdate = Database['public']['Tables']['vocab_bank']['Update']

export interface BookFilters {
  status?: BookStatus
  category?: string
  search?: string
}

export interface BookWithDetails {
  book: Book
  captures: PageCapture[]
  vocabulary: VocabWord[]
}

export interface UploadedPageImage {
  path: string
  publicUrl: string
}

export interface UploadPageCaptureInput {
  bookId: string
  file: File | Blob
  pageNumber?: number | null
  note?: string | null
  fileName?: string
}

/**
 * Thrown when inserting or renaming a vocabulary entry that already exists for the same book.
 */
export class DuplicateVocabWordError extends Error {
  readonly word: string

  constructor(word: string) {
    super(`"${word}" is already saved in this book's vocabulary bank.`)
    this.name = 'DuplicateVocabWordError'
    this.word = word
  }
}

function unwrapResult<T>(data: T | null, error: { message: string } | null, context: string): T {
  if (error) {
    throw new Error(`${context}: ${error.message}`)
  }
  if (data === null) {
    throw new Error(`${context}: unexpected empty response`)
  }
  return data
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'page-capture.jpg'
}

function extractBucketObjectPath(pathOrUrl: string): string | null {
  if (!pathOrUrl) return null
  if (!pathOrUrl.startsWith('http://') && !pathOrUrl.startsWith('https://')) {
    return pathOrUrl.replace(/^\/+/, '')
  }

  const marker = `/storage/v1/object/public/${BOOK_PAGES_BUCKET}/`
  const markerIndex = pathOrUrl.indexOf(marker)
  if (markerIndex === -1) {
    return null
  }

  const relativePath = pathOrUrl.slice(markerIndex + marker.length).split('?')[0]
  return decodeURIComponent(relativePath)
}

function inferExtension(file: File | Blob): string {
  if (typeof File !== 'undefined' && file instanceof File && file.name.includes('.')) {
    return file.name.split('.').pop()?.toLowerCase() || 'jpg'
  }
  const mimeSubtype = file.type.split('/')[1]?.toLowerCase()
  if (mimeSubtype === 'jpeg') return 'jpg'
  return mimeSubtype || 'jpg'
}

// ---------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------

/** Lists books ordered by newest first, with optional status, category, and text filters. */
export async function listBooks(filters: BookFilters = {}): Promise<Book[]> {
  const supabase = getSupabaseClient()
  let query = supabase.from('books').select('*').order('created_at', { ascending: false })

  if (filters.status) {
    query = query.eq('status', filters.status)
  }

  if (filters.category && filters.category !== 'All') {
    query = query.eq('category', filters.category)
  }

  const trimmedSearch = filters.search?.trim()
  if (trimmedSearch) {
    const escaped = trimmedSearch.replace(/[%_,]/g, '')
    if (escaped) {
      query = query.or(`title.ilike.%${escaped}%,author.ilike.%${escaped}%`)
    }
  }

  const { data, error } = await query
  return unwrapResult(data, error, 'Failed to list books')
}

/** Fetches a single book by ID, returning `null` if it does not exist. */
export async function getBookById(bookId: string): Promise<Book | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('books')
    .select('*')
    .eq('id', bookId)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to fetch book: ${error.message}`)
  }
  return data
}

/** Fetches a book alongside its page captures and vocabulary entries. */
export async function getBookWithDetails(bookId: string): Promise<BookWithDetails | null> {
  const book = await getBookById(bookId)
  if (!book) {
    return null
  }

  const [captures, vocabulary] = await Promise.all([
    listPageCaptures(bookId),
    listVocabWords(bookId),
  ])

  return { book, captures, vocabulary }
}

/** Creates a new book record. */
export async function createBook(input: NewBook): Promise<Book> {
  const title = input.title.trim()
  if (!title) {
    throw new Error('Book title is required.')
  }

  const supabase = getSupabaseClient()
  const payload: NewBook = {
    ...input,
    title,
    author: input.author?.trim() || null,
    category: input.category?.trim() || null,
    current_page: Math.max(0, input.current_page ?? 0),
    total_pages: Math.max(0, input.total_pages ?? 0),
  }

  const { data, error } = await supabase.from('books').insert(payload).select().single()
  return unwrapResult(data, error, 'Failed to create book')
}

/** Updates fields on an existing book record. */
export async function updateBook(bookId: string, updates: BookUpdate): Promise<Book> {
  const supabase = getSupabaseClient()
  const payload: BookUpdate = {
    ...updates,
    ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
    ...(updates.current_page !== undefined
      ? { current_page: Math.max(0, updates.current_page) }
      : {}),
    ...(updates.total_pages !== undefined
      ? { total_pages: Math.max(0, updates.total_pages) }
      : {}),
  }

  const { data, error } = await supabase
    .from('books')
    .update(payload)
    .eq('id', bookId)
    .select()
    .single()

  return unwrapResult(data, error, 'Failed to update book')
}

/**
 * Updates `current_page` (clamped to `[0, total_pages]` when `total_pages > 0`)
 * and syncs `status` between `'reading'` and `'completed'`.
 */
export async function updateBookProgress(bookId: string, currentPage: number): Promise<Book> {
  const existing = await getBookById(bookId)
  if (!existing) {
    throw new Error('Book not found.')
  }

  const normalizedPage =
    existing.total_pages > 0
      ? Math.max(0, Math.min(existing.total_pages, Math.floor(currentPage)))
      : Math.max(0, Math.floor(currentPage))

  let nextStatus: BookStatus = existing.status
  if (existing.total_pages > 0 && normalizedPage >= existing.total_pages) {
    nextStatus = 'completed'
  } else if (existing.status === 'completed' && normalizedPage < existing.total_pages) {
    nextStatus = 'reading'
  }

  return updateBook(bookId, {
    current_page: normalizedPage,
    status: nextStatus,
  })
}

/** Deletes a book (cascading its DB captures and vocab) and cleans up stored page photos. */
export async function deleteBook(bookId: string): Promise<void> {
  const captures = await listPageCaptures(bookId)
  const paths = captures
    .map((capture) => extractBucketObjectPath(capture.image_url))
    .filter((path): path is string => Boolean(path))

  const supabase = getSupabaseClient()
  if (paths.length > 0) {
    await supabase.storage.from(BOOK_PAGES_BUCKET).remove(paths)
  }

  const { error } = await supabase.from('books').delete().eq('id', bookId)
  if (error) {
    throw new Error(`Failed to delete book: ${error.message}`)
  }
}

// ---------------------------------------------------------------------------
// Storage (`book-pages`) & Page Captures
// ---------------------------------------------------------------------------

/** Uploads a page photo to the public `book-pages` bucket and returns its path and public URL. */
export async function uploadBookPageImage(
  bookId: string,
  file: File | Blob,
  options: { fileName?: string; contentType?: string } = {}
): Promise<UploadedPageImage> {
  const supabase = getSupabaseClient()
  const rawName =
    options.fileName ??
    (typeof File !== 'undefined' && file instanceof File
      ? file.name
      : `page-${Date.now()}.${inferExtension(file)}`)

  const safeName = sanitizeFileName(rawName)
  const uniquePrefix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const storagePath = `${bookId}/${uniquePrefix}-${safeName}`

  const { error: uploadError } = await supabase.storage
    .from(BOOK_PAGES_BUCKET)
    .upload(storagePath, file, {
      contentType: options.contentType ?? (file.type || 'image/jpeg'),
      upsert: false,
    })

  if (uploadError) {
    throw new Error(`Failed to upload page image: ${uploadError.message}`)
  }

  const { data } = supabase.storage.from(BOOK_PAGES_BUCKET).getPublicUrl(storagePath)
  return {
    path: storagePath,
    publicUrl: data.publicUrl,
  }
}

/** Deletes an image from the `book-pages` bucket using either its relative path or public URL. */
export async function deleteBookPageImage(storagePathOrUrl: string): Promise<void> {
  const objectPath = extractBucketObjectPath(storagePathOrUrl)
  if (!objectPath) {
    return
  }

  const supabase = getSupabaseClient()
  const { error } = await supabase.storage.from(BOOK_PAGES_BUCKET).remove([objectPath])
  if (error) {
    throw new Error(`Failed to delete page image: ${error.message}`)
  }
}

/** Lists page captures, optionally scoped to a single book, ordered newest first. */
export async function listPageCaptures(bookId?: string): Promise<PageCapture[]> {
  const supabase = getSupabaseClient()
  let query = supabase
    .from('page_captures')
    .select('*')
    .order('created_at', { ascending: false })

  if (bookId) {
    query = query.eq('book_id', bookId)
  }

  const { data, error } = await query
  return unwrapResult(data, error, 'Failed to list page captures')
}

/** Inserts a `page_captures` row for an existing image URL. */
export async function createPageCapture(input: NewPageCapture): Promise<PageCapture> {
  const supabase = getSupabaseClient()
  const payload: NewPageCapture = {
    ...input,
    note: input.note?.trim() || null,
    page_number: input.page_number ?? null,
  }

  const { data, error } = await supabase
    .from('page_captures')
    .insert(payload)
    .select()
    .single()

  return unwrapResult(data, error, 'Failed to create page capture')
}

/**
 * Uploads an image to `book-pages` and inserts the corresponding `page_captures` record.
 * Automatically removes the uploaded image if the database insert fails.
 */
export async function uploadAndCreatePageCapture(
  input: UploadPageCaptureInput
): Promise<PageCapture> {
  const uploaded = await uploadBookPageImage(input.bookId, input.file, {
    fileName: input.fileName,
  })

  try {
    return await createPageCapture({
      book_id: input.bookId,
      image_url: uploaded.publicUrl,
      page_number: input.pageNumber ?? null,
      note: input.note ?? null,
    })
  } catch (err) {
    await deleteBookPageImage(uploaded.path).catch(() => undefined)
    throw err
  }
}

/** Updates a page capture's metadata (`page_number`, `note`, or `image_url`). */
export async function updatePageCapture(
  captureId: string,
  updates: PageCaptureUpdate
): Promise<PageCapture> {
  const supabase = getSupabaseClient()
  const payload: PageCaptureUpdate = {
    ...updates,
    ...(updates.note !== undefined ? { note: updates.note?.trim() || null } : {}),
  }

  const { data, error } = await supabase
    .from('page_captures')
    .update(payload)
    .eq('id', captureId)
    .select()
    .single()

  return unwrapResult(data, error, 'Failed to update page capture')
}

/** Deletes a page capture row and removes its underlying image from `book-pages` if present. */
export async function deletePageCapture(captureId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { data: existing, error: fetchError } = await supabase
    .from('page_captures')
    .select('id, image_url')
    .eq('id', captureId)
    .maybeSingle()

  if (fetchError) {
    throw new Error(`Failed to locate page capture: ${fetchError.message}`)
  }
  if (!existing) {
    return
  }

  const { error: deleteError } = await supabase
    .from('page_captures')
    .delete()
    .eq('id', captureId)

  if (deleteError) {
    throw new Error(`Failed to delete page capture: ${deleteError.message}`)
  }

  await deleteBookPageImage(existing.image_url).catch(() => undefined)
}

// ---------------------------------------------------------------------------
// Vocabulary Bank
// ---------------------------------------------------------------------------

/** Lists vocabulary entries, optionally scoped to a single book, ordered newest first. */
export async function listVocabWords(bookId?: string): Promise<VocabWord[]> {
  const supabase = getSupabaseClient()
  let query = supabase
    .from('vocab_bank')
    .select('*')
    .order('created_at', { ascending: false })

  if (bookId) {
    query = query.eq('book_id', bookId)
  }

  const { data, error } = await query
  return unwrapResult(data, error, 'Failed to list vocabulary words')
}

/**
 * Adds a word to `vocab_bank`. Throws `DuplicateVocabWordError` if the same word
 * (case-insensitive) already exists for `book_id`.
 */
export async function addVocabWord(input: NewVocabWord): Promise<VocabWord> {
  const word = input.word.trim()
  const definition = input.definition.trim()
  if (!word) {
    throw new Error('Word is required.')
  }
  if (!definition) {
    throw new Error('Definition is required.')
  }

  const supabase = getSupabaseClient()
  const payload: NewVocabWord = {
    ...input,
    word,
    definition,
    phonetic: input.phonetic?.trim() || null,
    audio_url: input.audio_url?.trim() || null,
    part_of_speech: input.part_of_speech?.trim() || null,
    example_sentence: input.example_sentence?.trim() || null,
  }

  const { data, error } = await supabase
    .from('vocab_bank')
    .insert(payload)
    .select()
    .single()

  if (error?.code === '23505') {
    throw new DuplicateVocabWordError(word)
  }

  return unwrapResult(data, error, 'Failed to add vocabulary word')
}

/** Updates an existing vocabulary entry. */
export async function updateVocabWord(
  vocabId: string,
  updates: VocabWordUpdate
): Promise<VocabWord> {
  const supabase = getSupabaseClient()
  const payload: VocabWordUpdate = {
    ...updates,
    ...(updates.word !== undefined ? { word: updates.word.trim() } : {}),
    ...(updates.definition !== undefined
      ? { definition: updates.definition.trim() }
      : {}),
  }

  const { data, error } = await supabase
    .from('vocab_bank')
    .update(payload)
    .eq('id', vocabId)
    .select()
    .single()

  if (error?.code === '23505') {
    throw new DuplicateVocabWordError(payload.word ?? 'word')
  }

  return unwrapResult(data, error, 'Failed to update vocabulary word')
}

/** Deletes a vocabulary entry by ID. */
export async function deleteVocabWord(vocabId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.from('vocab_bank').delete().eq('id', vocabId)
  if (error) {
    throw new Error(`Failed to delete vocabulary word: ${error.message}`)
  }
}
