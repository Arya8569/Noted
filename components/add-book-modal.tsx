'use client'

import { useEffect, useState } from 'react'
import { BookOpen, Check, Loader2, Search, Sparkles, X } from 'lucide-react'
import type { BookStatus } from '@/src/lib/supabase'
import type { Book, NewBook } from '@/src/services/libraryService'

interface GoogleBookVolume {
  id: string
  title: string
  author: string
  coverUrl: string | null
  totalPages: number
  category: string
  publishedYear?: string
}

interface GoogleBooksApiItem {
  id: string
  volumeInfo?: {
    title?: string
    authors?: string[]
    pageCount?: number
    categories?: string[]
    publishedDate?: string
    imageLinks?: {
      thumbnail?: string
      smallThumbnail?: string
    }
  }
}

interface OpenLibraryDoc {
  key?: string
  title?: string
  author_name?: string[]
  number_of_pages_median?: number
  cover_i?: number
  first_publish_year?: number
  subject?: string[]
}

interface AddBookModalProps {
  open: boolean
  initialQuery?: string
  onClose: () => void
  onCreateBook: (input: NewBook) => Promise<Book>
}

const CATEGORY_OPTIONS = ['Non-Fiction', 'Tech & Design', 'Classics', 'Business', 'Fiction', 'Science', 'Biography']

const bookSearchCache = new Map<string, GoogleBookVolume[]>()
let googleCooldownUntil = 0

function toHttpsUrl(url?: string): string | null {
  if (!url) return null
  return url.replace(/^http:\/\//i, 'https://')
}

function mapVolume(item: GoogleBooksApiItem): GoogleBookVolume | null {
  const info = item.volumeInfo
  const title = info?.title?.trim()
  if (!title) return null

  const coverUrl = toHttpsUrl(info?.imageLinks?.thumbnail ?? info?.imageLinks?.smallThumbnail)
  return {
    id: item.id,
    title,
    author: info?.authors?.join(', ') || 'Unknown author',
    coverUrl,
    totalPages: typeof info?.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : 0,
    category: info?.categories?.[0] || 'Non-Fiction',
    publishedYear: info?.publishedDate?.slice(0, 4),
  }
}

function mapOpenLibraryDoc(doc: OpenLibraryDoc, index: number): GoogleBookVolume | null {
  const title = doc.title?.trim()
  if (!title) return null

  return {
    id: doc.key ?? `ol-${index}-${title}`,
    title,
    author: doc.author_name?.slice(0, 2).join(', ') || 'Unknown author',
    coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
    totalPages:
      typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
        ? doc.number_of_pages_median
        : 0,
    category: doc.subject?.[0] || 'Non-Fiction',
    publishedYear: doc.first_publish_year ? String(doc.first_publish_year) : undefined,
  }
}

async function searchGoogleBooks(
  query: string,
  signal: AbortSignal
): Promise<GoogleBookVolume[]> {
  const endpoint = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=6`
  const response = await fetch(endpoint, { signal })
  if (response.status === 429) {
    googleCooldownUntil = Date.now() + 60_000
    throw new Error('429')
  }
  if (!response.ok) {
    throw new Error(String(response.status))
  }
  const payload = (await response.json()) as { items?: GoogleBooksApiItem[] }
  return (payload.items ?? [])
    .map(mapVolume)
    .filter((item): item is GoogleBookVolume => item !== null)
}

async function searchOpenLibrary(
  query: string,
  signal: AbortSignal
): Promise<GoogleBookVolume[]> {
  const endpoint = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=6&fields=key,title,author_name,number_of_pages_median,cover_i,first_publish_year,subject`
  const response = await fetch(endpoint, { signal })
  if (!response.ok) {
    throw new Error(`Open Library returned ${response.status}`)
  }
  const payload = (await response.json()) as { docs?: OpenLibraryDoc[] }
  return (payload.docs ?? [])
    .map(mapOpenLibraryDoc)
    .filter((item): item is GoogleBookVolume => item !== null)
}

export default function AddBookModal({
  open,
  initialQuery = '',
  onClose,
  onCreateBook,
}: AddBookModalProps) {
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState<GoogleBookVolume[]>([])
  const [selectedVolumeId, setSelectedVolumeId] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [title, setTitle] = useState(initialQuery)
  const [author, setAuthor] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [totalPages, setTotalPages] = useState('0')
  const [currentPage, setCurrentPage] = useState('0')
  const [status, setStatus] = useState<BookStatus>('reading')
  const [category, setCategory] = useState('Non-fiction')
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setQuery(initialQuery)
    setTitle(initialQuery)
    setAuthor('')
    setCoverUrl('')
    setTotalPages('0')
    setCurrentPage('0')
    setStatus('reading')
    setCategory('Non-fiction')
    setResults([])
    setSelectedVolumeId(null)
    setSearchError(null)
    setSubmitError(null)
  }, [open, initialQuery])

  useEffect(() => {
    if (!open) return
    const trimmed = query.trim()
    if (trimmed.length < 3) {
      setResults([])
      setSearchError(null)
      return
    }

    const cacheKey = trimmed.toLowerCase()
    const cached = bookSearchCache.get(cacheKey)
    if (cached) {
      setResults(cached)
      setSearchError(null)
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setSearching(true)
      setSearchError(null)
      try {
        let mapped: GoogleBookVolume[] = []
        if (Date.now() >= googleCooldownUntil) {
          try {
            mapped = await searchGoogleBooks(trimmed, controller.signal)
          } catch (gbErr) {
            if (controller.signal.aborted) return
            mapped = await searchOpenLibrary(trimmed, controller.signal)
            void gbErr
          }
        } else {
          mapped = await searchOpenLibrary(trimmed, controller.signal)
        }

        if (mapped.length > 0) {
          bookSearchCache.set(cacheKey, mapped)
        }
        setResults(mapped)
      } catch {
        if (controller.signal.aborted) return
        setResults([])
        setSearchError(
          'Book lookup is temporarily unavailable. You can still enter the book details manually below.'
        )
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false)
        }
      }
    }, 550)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [open, query])

  if (!open) return null

  const applyVolume = (volume: GoogleBookVolume) => {
    setSelectedVolumeId(volume.id)
    setTitle(volume.title)
    setAuthor(volume.author)
    setCoverUrl(volume.coverUrl ?? '')
    setTotalPages(String(volume.totalPages))
    setCategory(volume.category)
    setSubmitError(null)
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setSubmitError('Please enter a book title.')
      return
    }

    const parsedTotal = Math.max(0, Number.parseInt(totalPages, 10) || 0)
    const parsedCurrent = Math.max(0, Number.parseInt(currentPage, 10) || 0)

    setSaving(true)
    setSubmitError(null)
    try {
      await onCreateBook({
        title: cleanTitle,
        author: author.trim() || null,
        cover_url: coverUrl.trim() || null,
        total_pages: parsedTotal,
        current_page: parsedTotal > 0 ? Math.min(parsedCurrent, parsedTotal) : parsedCurrent,
        status,
        category: category.trim() || 'Non-fiction',
      })
      onClose()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save book.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-book-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="section-eyebrow">ADD TO YOUR SHELF</span>
            <h2 id="add-book-modal-title">Add a book</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close add book modal"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-search-box">
          <Search size={15} className="search-icon" />
          <input
            type="search"
            aria-label="Search Google Books"
            placeholder="Search by title or author via Google Books..."
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              if (!selectedVolumeId && !author && !coverUrl) {
                setTitle(event.target.value)
              }
            }}
            autoFocus
          />
          {searching && <Loader2 size={15} className="spin-icon" aria-label="Searching" />}
        </div>

        {searchError && <p className="modal-helper-error">{searchError}</p>}

        {results.length > 0 && (
          <div className="gb-results" role="listbox" aria-label="Google Books matches">
            {results.map((volume) => {
              const isSelected = selectedVolumeId === volume.id
              return (
                <button
                  key={volume.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`gb-result-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => applyVolume(volume)}
                >
                  <div className="gb-thumb">
                    {volume.coverUrl ? (
                      <img src={volume.coverUrl} alt={volume.title} />
                    ) : (
                      <BookOpen size={16} />
                    )}
                  </div>
                  <div className="gb-meta">
                    <span className="gb-title">{volume.title}</span>
                    <span className="gb-author">{volume.author}</span>
                    <span className="gb-specs">
                      {volume.totalPages > 0 ? `${volume.totalPages} pages` : 'Page count n/a'}
                      {volume.publishedYear ? ` · ${volume.publishedYear}` : ''}
                    </span>
                  </div>
                  {isSelected && (
                    <span className="gb-picked">
                      <Check size={12} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-form-heading">
            <Sparkles size={13} />
            <span>Book details (auto-filled or manual entry)</span>
          </div>

          <div className="modal-field-grid">
            <label className="modal-field modal-field-wide">
              <span>Title *</span>
              <input
                type="text"
                required
                placeholder="e.g. The Psychology of Money"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>

            <label className="modal-field">
              <span>Author</span>
              <input
                type="text"
                placeholder="e.g. Morgan Housel"
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
              />
            </label>

            <label className="modal-field">
              <span>Category</span>
              <input
                type="text"
                list="book-category-suggestions"
                placeholder="Non-fiction"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              />
              <datalist id="book-category-suggestions">
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </label>

            <label className="modal-field">
              <span>Status</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as BookStatus)}
              >
                <option value="reading">Currently reading</option>
                <option value="wishlist">Wishlist</option>
                <option value="completed">Completed</option>
              </select>
            </label>

            <label className="modal-field">
              <span>Total pages</span>
              <input
                type="number"
                min={0}
                value={totalPages}
                onChange={(event) => setTotalPages(event.target.value)}
              />
            </label>

            <label className="modal-field">
              <span>Current page</span>
              <input
                type="number"
                min={0}
                value={currentPage}
                onChange={(event) => setCurrentPage(event.target.value)}
              />
            </label>

            <label className="modal-field modal-field-wide">
              <span>Cover image URL (optional)</span>
              <input
                type="url"
                placeholder="https://..."
                value={coverUrl}
                onChange={(event) => setCoverUrl(event.target.value)}
              />
            </label>
          </div>

          {submitError && <p className="modal-helper-error">{submitError}</p>}

          <div className="modal-actions">
            <button type="button" className="quiet-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? 'Saving...' : 'Save to bookshelf'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
