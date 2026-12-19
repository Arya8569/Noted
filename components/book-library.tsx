'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookMarked,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Grid2X2,
  Heart,
  HelpCircle,
  Layers3,
  Library,
  Loader2,
  LogOut,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react'
import AddBookModal from '@/components/add-book-modal'
import CapturedPagesTab from '@/components/captured-pages-tab'
import MeaningsTab, { playWordAudio } from '@/components/meanings-tab'
import PageCaptureLightbox from '@/components/page-capture-lightbox'
import type { BookStatus } from '@/src/lib/supabase'
import {
  createBook,
  deletePageCapture,
  deleteVocabWord,
  listBooks,
  listPageCaptures,
  listVocabWords,
  updateBook,
  type Book,
  type NewBook,
  type PageCapture,
  type VocabWord,
} from '@/src/services/libraryService'

const COVER_TONES = ['sage', 'paper', 'gold', 'ink', 'blue'] as const
type CoverTone = (typeof COVER_TONES)[number]

const STATUS_FILTER_OPTIONS = [
  { label: 'All statuses', value: 'all' },
  { label: 'Reading', value: 'reading' },
  { label: 'Completed', value: 'completed' },
  { label: 'Wishlist', value: 'wishlist' },
] as const

const navItems = [
  { label: 'My Bookshelf', shortLabel: 'Shelf', icon: Library },
  { label: 'Currently Reading', shortLabel: 'Reading', icon: BookOpen },
  { label: 'Captured Pages', shortLabel: 'Pages', icon: Camera },
  { label: 'Vocabulary Bank', shortLabel: 'Words', icon: Layers3 },
  { label: 'Wishlist', shortLabel: 'Wishlist', icon: Heart },
]

function getBookTone(book: Book): CoverTone {
  let hash = 0
  for (let i = 0; i < book.id.length; i += 1) {
    hash = (hash * 31 + book.id.charCodeAt(i)) % COVER_TONES.length
  }
  return COVER_TONES[Math.abs(hash) % COVER_TONES.length]
}

function calcProgressPercent(currentPage: number, totalPages: number): number {
  if (totalPages <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((currentPage / totalPages) * 100)))
}

function formatStatusLabel(status: BookStatus): string {
  if (status === 'completed') return 'Finished'
  if (status === 'wishlist') return 'On your wishlist'
  return 'Currently reading'
}

function isSchemaOrPermissionError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err)
  return /permission denied|42501|does not exist|schema cache|pgrst/i.test(message)
}

function matchesCategoryFilter(book: Book, category: string): boolean {
  if (category === 'All') return true
  if (category === 'Completed') return book.status === 'completed'
  const normalized = (book.category ?? '').trim().toLowerCase()
  if (category === 'Tech & Design') {
    return ['tech & design', 'design', 'tech', 'technology', 'business'].includes(normalized)
  }
  return normalized === category.toLowerCase()
}

function Cover({ book, className = '' }: { book: Book; className?: string }) {
  const [imgFailed, setImgFailed] = useState(false)
  const tone = getBookTone(book)

  useEffect(() => {
    setImgFailed(false)
  }, [book.cover_url])

  if (book.cover_url && !imgFailed) {
    return (
      <div className={`book-cover book-cover-photo ${className}`}>
        <img
          src={book.cover_url}
          alt={`${book.title} book cover`}
          className="cover-photo"
          onError={() => setImgFailed(true)}
        />
      </div>
    )
  }

  return (
    <div className={`book-cover cover-${tone} ${className}`} aria-label={`${book.title} book cover`} role="img">
      <span className="cover-rule" />
      <span className="cover-kicker">{book.category || 'Personal Library'}</span>
      <span className="cover-title">
        {book.title
          .split(' ')
          .slice(0, 4)
          .map((word, index) => (
            <span key={index}>{word}</span>
          ))}
      </span>
      <span className="cover-bottom">{(book.author || 'Unknown author').toUpperCase()}</span>
      <span className="cover-mark">
        {tone === 'sage' ? '◉' : tone === 'ink' ? '✦' : '✳'}
      </span>
    </div>
  )
}

function Sidebar({
  active,
  bookCount,
  readingCount,
  captureCount,
  vocabCount,
  onNavigate,
  onAddBook,
  onProfileClick,
}: {
  active: string
  bookCount: number
  readingCount: number
  captureCount: number
  vocabCount: number
  onNavigate: (item: string) => void
  onAddBook: () => void
  onProfileClick: () => void
}) {
  return (
    <aside className="sidebar w-full lg:w-64 shrink-0 bg-white flex flex-col justify-between px-5 py-4 lg:h-full lg:overflow-hidden border-b lg:border-b-0 lg:border-r border-[#ECEAE4]">
      <div className="sidebar-top">
        <button
          className="brand"
          onClick={() => onNavigate('My Bookshelf')}
          aria-label="Go to my bookshelf"
        >
          <span className="brand-mark">
            <BookOpen size={17} strokeWidth={2.5} />
          </span>
          <span>NOTED.</span>
        </button>

        <button
          type="button"
          className="mobile-top-add"
          onClick={onAddBook}
          aria-label="Add book"
        >
          <Plus size={14} />
          <span>Add</span>
        </button>

        <div className="nav-label">MENU</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navItems.map(({ label, icon: Icon }) => {
            const count =
              label === 'Captured Pages'
                ? captureCount
                : label === 'Vocabulary Bank'
                  ? vocabCount
                  : label === 'Currently Reading'
                    ? readingCount
                    : null
            return (
              <button
                key={label}
                onClick={() => onNavigate(label)}
                className={`nav-item ${active === label ? 'active' : ''}`}
              >
                <span className="nav-icon">
                  <Icon size={15} />
                </span>
                <span>{label}</span>
                {count !== null && (
                  <span className="nav-count">{count}</span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="nav-section-divider">
          <div className="nav-label nav-label-secondary">PREFERENCES</div>
          <div className="nav-list utility-list">
            {[
              { label: 'Settings', icon: Settings },
              { label: 'Export Notes', icon: Download },
              { label: 'Help & support', icon: HelpCircle },
              { label: 'Log out', icon: LogOut },
            ].map(({ label, icon: Icon }) => (
              <button
                key={label}
                onClick={() => onNavigate(label)}
                className={`nav-item utility-item ${active === label ? 'active' : ''}`}
              >
                <span className="nav-icon">
                  <Icon size={15} />
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="sidebar-footer space-y-2.5 pt-3">
        <div className="sidebar-bottom">
          <div className="reading-card">
            <div className="reading-orbit orbit-one" />
            <div className="reading-orbit orbit-two" />
            <span className="reading-dot" />
            <span className="reading-card-mark">✳</span>
            <span className="reading-card-pill">
              {bookCount} {bookCount === 1 ? 'book' : 'books'} · {vocabCount}{' '}
              {vocabCount === 1 ? 'word' : 'words'}
            </span>
          </div>
          <p className="sidebar-caption">A little progress, every day.</p>
          <span className="sidebar-subcaption">YOUR QUIET CORNER</span>
        </div>
        <button type="button" className="sidebar-profile w-full" onClick={onProfileClick}>
          <span className="avatar">D</span>
          <span className="profile-copy">
            <b>David Workman</b>
            <small>Personal library</small>
          </span>
          <MoreHorizontal size={16} />
        </button>
      </div>
    </aside>
  )
}

function BookCard({
  book,
  onOpen,
  onChangePage,
  onMarkCompleted,
}: {
  book: Book
  onOpen: () => void
  onChangePage: (book: Book, nextPage: number) => void
  onMarkCompleted: (book: Book) => void
}) {
  const percent = calcProgressPercent(book.current_page, book.total_pages)
  const readyToComplete =
    book.total_pages > 0 && book.current_page >= book.total_pages && book.status !== 'completed'

  return (
    <div className="book-card-shell">
      <button className="book-card" onClick={onOpen} aria-label={`Open ${book.title}`}>
        <div className="cover-wrap">
          <Cover book={book} />
          <span className="book-open-hint">
            <ArrowUpRight size={16} />
          </span>
        </div>
        <div className="book-meta">
          <span className="book-title">{book.title}</span>
          <span className="book-author">{book.author || 'Unknown author'}</span>
          <div className="progress-line">
            <span style={{ width: `${percent}%` }} />
          </div>
          <div className="book-progress-label">
            <span>{formatStatusLabel(book.status)}</span>
            <span>
              {book.status === 'wishlist'
                ? 'Want to read'
                : book.total_pages > 0
                  ? `${book.current_page} / ${book.total_pages} p. (${percent}%)`
                  : `${book.current_page} p.`}
            </span>
          </div>
        </div>
      </button>

      {book.status !== 'wishlist' && (
        <div className="card-progress-bar" onClick={(event) => event.stopPropagation()}>
          <div className="card-stepper" aria-label={`Update page progress for ${book.title}`}>
            <button
              type="button"
              aria-label={`Decrease page for ${book.title}`}
              onClick={() => onChangePage(book, Math.max(0, book.current_page - 1))}
            >
              <ChevronLeft size={13} />
            </button>
            <input
              type="number"
              min={0}
              max={book.total_pages > 0 ? book.total_pages : undefined}
              aria-label={`Current page for ${book.title}`}
              value={book.current_page}
              onChange={(event) => {
                const parsed = Number.parseInt(event.target.value, 10)
                onChangePage(book, Number.isNaN(parsed) ? 0 : Math.max(0, parsed))
              }}
            />
            <button
              type="button"
              aria-label={`Increase page for ${book.title}`}
              onClick={() => onChangePage(book, book.current_page + 1)}
            >
              <ChevronRight size={13} />
            </button>
          </div>
          <span className="card-percent-pill">{percent}%</span>
        </div>
      )}

      {readyToComplete && (
        <div className="card-complete-prompt" onClick={(event) => event.stopPropagation()}>
          <span className="prompt-dot" />
          <span>Reached end</span>
          <button type="button" onClick={() => onMarkCompleted(book)}>
            Mark completed
          </button>
        </div>
      )}
    </div>
  )
}

export default function BookLibrary() {
  const [books, setBooks] = useState<Book[]>([])
  const [loadingBooks, setLoadingBooks] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Book | null>(null)
  const [activeNav, setActiveNav] = useState('My Bookshelf')
  const [tab, setTab] = useState<'captures' | 'words'>('captures')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | BookStatus>('all')
  const [category, setCategory] = useState('All')
  const [showAllBooks, setShowAllBooks] = useState(false)

  const [allCaptures, setAllCaptures] = useState<PageCapture[]>([])
  const [captures, setCaptures] = useState<PageCapture[]>([])
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [allVocabWords, setAllVocabWords] = useState<VocabWord[]>([])
  const [vocabulary, setVocabulary] = useState<VocabWord[]>([])
  const [vocabBookFilter, setVocabBookFilter] = useState<string>('all')
  const [globalFlashcards, setGlobalFlashcards] = useState(false)
  const [globalRevealedIds, setGlobalRevealedIds] = useState<Set<string>>(new Set())
  const [deletingGlobalVocabId, setDeletingGlobalVocabId] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<PageCapture | null>(null)
  const [deletingGlobalId, setDeletingGlobalId] = useState<string | null>(null)

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [addModalSeedQuery, setAddModalSeedQuery] = useState('')
  const [dismissedCompleteId, setDismissedCompleteId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [sortOpen, setSortOpen] = useState(false)

  const progressTimersRef = useRef<Record<string, number>>({})
  const noticeTimerRef = useRef<number | null>(null)

  const notify = useCallback((message: string) => {
    setNotice(message)
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current)
    }
    noticeTimerRef.current = window.setTimeout(() => setNotice(''), 2800)
  }, [])

  const fetchLibrary = useCallback(async (isRetry = false) => {
    setLoadingBooks(true)
    setLoadError(null)
    try {
      const [fetchedBooks, fetchedCaptures, fetchedVocab] = await Promise.all([
        listBooks(),
        listPageCaptures().catch(() => [] as PageCapture[]),
        listVocabWords().catch(() => [] as VocabWord[]),
      ])
      setBooks(fetchedBooks)
      setAllCaptures(fetchedCaptures)
      setAllVocabWords(fetchedVocab)
    } catch (err) {
      if (!isRetry && isSchemaOrPermissionError(err)) {
        setBooks([])
        setAllCaptures([])
        setAllVocabWords([])
        setLoadError(null)
      } else {
        setLoadError('Unable to reach your library right now. Check your connection and try again.')
      }
    } finally {
      setLoadingBooks(false)
    }
  }, [])

  useEffect(() => {
    void fetchLibrary()
    return () => {
      Object.values(progressTimersRef.current).forEach((timerId) =>
        window.clearTimeout(timerId)
      )
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current)
      }
    }
  }, [fetchLibrary])

  useEffect(() => {
    if (!selected) {
      setCaptures([])
      setVocabulary([])
      setLoadingDetail(false)
      return
    }

    let cancelled = false
    setLoadingDetail(true)
    Promise.all([
      listPageCaptures(selected.id).catch(() => [] as PageCapture[]),
      listVocabWords(selected.id).catch(() => [] as VocabWord[]),
    ])
      .then(([bookCaptures, bookVocab]) => {
        if (cancelled) return
        setCaptures(bookCaptures)
        setVocabulary(bookVocab)
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false)
      })

    return () => {
      cancelled = true
    }
  }, [selected?.id])

  const visibleBooks = useMemo(() => {
    const query = search.trim().toLowerCase()
    return books.filter((book) => {
      const queryMatch =
        !query ||
        `${book.title} ${book.author ?? ''} ${book.category ?? ''}`
          .toLowerCase()
          .includes(query)
      const statusMatch = statusFilter === 'all' || book.status === statusFilter
      const categoryMatch = matchesCategoryFilter(book, category)
      const navMatch =
        activeNav === 'Currently Reading'
          ? book.status === 'reading'
          : activeNav === 'Wishlist'
            ? book.status === 'wishlist'
            : true

      return queryMatch && statusMatch && categoryMatch && navMatch
    })
  }, [books, search, statusFilter, category, activeNav])

  const isFilteredView =
    showAllBooks ||
    Boolean(search.trim()) ||
    statusFilter !== 'all' ||
    category !== 'All' ||
    activeNav !== 'My Bookshelf'

  const displayedBooks = isFilteredView ? visibleBooks : visibleBooks.slice(0, 8)

  const navigate = (label: string) => {
    setActiveNav(label)
    setSelected(null)
    setSearch('')
    if (label === 'Vocabulary Bank') setTab('words')
    if (label === 'Captured Pages') setTab('captures')
  }

  const openAddModal = (seedQuery = '') => {
    setAddModalSeedQuery(seedQuery)
    setAddModalOpen(true)
  }

  const handleCreateBook = async (input: NewBook): Promise<Book> => {
    const created = await createBook(input)
    setBooks((current) => [created, ...current])
    setSelected(created)
    setActiveNav('My Bookshelf')
    setSearch('')
    notify(`“${created.title}” was added to your shelf.`)
    return created
  }

  const handlePageChange = (book: Book, rawNextPage: number) => {
    const clampedPage =
      book.total_pages > 0
        ? Math.max(0, Math.min(book.total_pages, Math.floor(rawNextPage)))
        : Math.max(0, Math.floor(rawNextPage))

    if (clampedPage < book.total_pages && dismissedCompleteId === book.id) {
      setDismissedCompleteId(null)
    }

    setBooks((items) =>
      items.map((item) =>
        item.id === book.id ? { ...item, current_page: clampedPage } : item
      )
    )
    setSelected((prev) =>
      prev && prev.id === book.id ? { ...prev, current_page: clampedPage } : prev
    )

    const existingTimer = progressTimersRef.current[book.id]
    if (existingTimer) {
      window.clearTimeout(existingTimer)
    }

    progressTimersRef.current[book.id] = window.setTimeout(async () => {
      try {
        const updated = await updateBook(book.id, { current_page: clampedPage })
        setBooks((items) =>
          items.map((item) => (item.id === updated.id ? updated : item))
        )
        setSelected((prev) =>
          prev && prev.id === updated.id ? updated : prev
        )
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Failed to save reading progress.'
        )
      }
    }, 300)
  }

  const handleMarkCompleted = async (book: Book) => {
    const targetPage =
      book.total_pages > 0 ? Math.max(book.current_page, book.total_pages) : book.current_page

    setBooks((items) =>
      items.map((item) =>
        item.id === book.id
          ? { ...item, status: 'completed', current_page: targetPage }
          : item
      )
    )
    setSelected((prev) =>
      prev && prev.id === book.id
        ? { ...prev, status: 'completed', current_page: targetPage }
        : prev
    )

    try {
      const updated = await updateBook(book.id, {
        status: 'completed',
        current_page: targetPage,
      })
      setBooks((items) =>
        items.map((item) => (item.id === updated.id ? updated : item))
      )
      setSelected((prev) =>
        prev && prev.id === updated.id ? updated : prev
      )
      notify(`Marked “${updated.title}” as completed!`)
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not update book status.'
      )
    }
  }

  const handleCaptureCreated = (created: PageCapture) => {
    setCaptures((current) => [created, ...current])
    setAllCaptures((current) => [created, ...current])
  }

  const handleDeleteCapture = async (captureId: string) => {
    try {
      await deletePageCapture(captureId)
      setCaptures((current) => current.filter((item) => item.id !== captureId))
      setAllCaptures((current) => current.filter((item) => item.id !== captureId))
      setLightbox((current) => (current?.id === captureId ? null : current))
      notify('Captured page deleted.')
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not delete captured page.'
      )
    }
  }

  const handleWordAdded = (created: VocabWord) => {
    setVocabulary((current) => [created, ...current])
    setAllVocabWords((current) => [created, ...current])
  }

  const handleDeleteWord = async (vocabId: string) => {
    try {
      await deleteVocabWord(vocabId)
      setVocabulary((current) => current.filter((item) => item.id !== vocabId))
      setAllVocabWords((current) => current.filter((item) => item.id !== vocabId))
      notify('Word removed from vocabulary bank.')
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Could not delete vocabulary word.'
      )
    }
  }

  const booksById = useMemo(() => {
    const map = new Map<string, Book>()
    books.forEach((book) => map.set(book.id, book))
    return map
  }, [books])

  const visibleGlobalCaptures = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return allCaptures
    return allCaptures.filter((capture) => {
      const book = booksById.get(capture.book_id)
      const haystack = `${book?.title ?? ''} ${book?.author ?? ''} ${capture.note ?? ''} ${capture.page_number ?? ''}`.toLowerCase()
      return haystack.includes(query)
    })
  }, [allCaptures, booksById, search])

  const visibleGlobalVocab = useMemo(() => {
    const query = search.trim().toLowerCase()
    return allVocabWords.filter((item) => {
      if (vocabBookFilter !== 'all' && item.book_id !== vocabBookFilter) {
        return false
      }
      if (!query) return true
      const book = booksById.get(item.book_id)
      const haystack = `${item.word} ${item.definition} ${item.part_of_speech ?? ''} ${book?.title ?? ''}`.toLowerCase()
      return haystack.includes(query)
    })
  }, [allVocabWords, booksById, search, vocabBookFilter])

  const activeStatusLabel =
    STATUS_FILTER_OPTIONS.find((opt) => opt.value === statusFilter)?.label ?? 'All statuses'

  const pageTitle = selected
    ? selected.title
    : activeNav === 'My Bookshelf'
      ? 'My bookshelf'
      : activeNav

  const categories = [
    {
      name: 'Completed',
      count: books.filter((b) => matchesCategoryFilter(b, 'Completed')).length,
      label: 'Finished reading',
      kicker: 'DONE',
    },
    {
      name: 'Non-Fiction',
      count: books.filter((b) => matchesCategoryFilter(b, 'Non-Fiction')).length,
      label: 'Ideas & real lives',
      kicker: 'NON-FICTION',
    },
    {
      name: 'Tech & Design',
      count: books.filter((b) => matchesCategoryFilter(b, 'Tech & Design')).length,
      label: 'Craft, systems & tools',
      kicker: 'TECH & DESIGN',
    },
    {
      name: 'Classics',
      count: books.filter((b) => matchesCategoryFilter(b, 'Classics')).length,
      label: 'Stories that stay',
      kicker: 'CLASSICS',
    },
  ]

  const selectedPercent = selected
    ? calcProgressPercent(selected.current_page, selected.total_pages)
    : 0
  const showDetailCompletionPrompt = Boolean(
    selected &&
      selected.total_pages > 0 &&
      selected.current_page >= selected.total_pages &&
      selected.status !== 'completed' &&
      dismissedCompleteId !== selected.id
  )

  return (
    <div className="app-shell min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:flex-row bg-[#F7F6F2]">
      <Sidebar
        active={activeNav}
        bookCount={books.length}
        readingCount={books.filter((book) => book.status === 'reading').length}
        captureCount={allCaptures.length}
        vocabCount={allVocabWords.length}
        onNavigate={navigate}
        onAddBook={() => openAddModal(search.trim())}
        onProfileClick={() => notify('Signed in as David Workman')}
      />
      <main className="workspace flex-1 min-w-0 overflow-y-auto">
        <header className="hero">
          <div className="hero-top">
            <div className="breadcrumb">
              <span>MY LIBRARY</span>
              <ChevronRight size={13} />
              <span>{selected ? 'BOOK NOTES' : 'YOUR COLLECTION'}</span>
            </div>
            <div className="hero-actions">
              <button
                className="icon-button notification-button"
                aria-label="Notifications"
                onClick={() => notify('You’re all caught up.')}
              >
                <span className="notification-dot" />
                <Sparkles size={17} />
              </button>
              <button
                className="top-profile"
                onClick={() => notify('Signed in as David Workman')}
              >
                <span className="avatar">D</span>
                <span>David Workman</span>
                <ChevronDown size={14} />
              </button>
              {selected && (
                <button className="add-button" onClick={() => openAddModal('')}>
                  <Plus size={16} /> Add Book
                </button>
              )}
            </div>
          </div>
          <div className="hero-heading">
            <div>
              <span className="eyebrow">A HOME FOR THE BOOKS YOU LOVE</span>
              <h1>{pageTitle}</h1>
              <p>
                {selected
                  ? `A reading space for ${selected.author || 'your notes'}`
                  : 'A little space to remember what you read.'}
              </p>
            </div>
            {selected && (
              <button className="back-button" onClick={() => setSelected(null)}>
                <ArrowLeft size={15} /> Back to bookshelf
              </button>
            )}
          </div>
          {!selected && (
            <div className="search-bar">
              <div className="filter-wrap">
                <button
                  className="filter-select"
                  onClick={() => setSortOpen(!sortOpen)}
                  aria-expanded={sortOpen}
                >
                  <SlidersHorizontal size={14} />
                  <span>{activeStatusLabel}</span>
                  <ChevronDown size={13} />
                </button>
                {sortOpen && (
                  <div className="filter-menu">
                    {STATUS_FILTER_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => {
                          setStatusFilter(option.value)
                          setSortOpen(false)
                        }}
                      >
                        {option.label}
                        {statusFilter === option.value && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span className="search-divider" />
              <Search size={16} className="search-icon" />
              <input
                id="book-search"
                aria-label="Search your library"
                placeholder="Filter by title or author, or press Enter to add..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && search.trim() && visibleBooks.length === 0) {
                    openAddModal(search.trim())
                  }
                }}
              />
              {search.trim() && (
                <button
                  className="clear-search"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
              <button
                className="search-submit"
                onClick={() => {
                  if (search.trim() && visibleBooks.length === 0) {
                    openAddModal(search.trim())
                  } else if (!search.trim()) {
                    openAddModal('')
                  } else {
                    notify(`Showing ${visibleBooks.length} matching book(s).`)
                  }
                }}
              >
                <Plus size={14} />
                <span>{search.trim() && visibleBooks.length === 0 ? 'Add Book' : 'Find / Add'}</span>
              </button>
            </div>
          )}
        </header>

        {selected ? (
          <section className="detail-page">
            <div className="detail-book-row">
              <div className="detail-cover-wrap">
                <Cover book={selected} />
                <span className="cover-shadow" />
              </div>
              <div className="detail-info">
                <div className="detail-overline">
                  <span className="status-dot" />
                  {selected.status === 'completed'
                    ? 'FINISHED READING'
                    : selected.status === 'wishlist'
                      ? 'ON YOUR WISHLIST'
                      : 'CURRENTLY READING'}
                  {selected.category && (
                    <span className="detail-category">{selected.category}</span>
                  )}
                </div>
                <h2>{selected.title}</h2>
                <p className="detail-author">
                  by {selected.author || 'Unknown author'}
                </p>
                <div className="page-update">
                  <div className="page-title">
                    <span>YOUR READING PROGRESS</span>
                    <span className="progress-percent">{selectedPercent}%</span>
                  </div>
                  <div className="progress-line detail-progress">
                    <span style={{ width: `${selectedPercent}%` }} />
                  </div>
                  <div className="page-row">
                    <label htmlFor="current-page">Current page</label>
                    <div className="page-counter">
                      <button
                        onClick={() =>
                          handlePageChange(selected, Math.max(0, selected.current_page - 1))
                        }
                        aria-label="Decrease current page"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <input
                        id="current-page"
                        type="number"
                        min={0}
                        max={selected.total_pages > 0 ? selected.total_pages : undefined}
                        value={selected.current_page}
                        onChange={(event) => {
                          const parsed = Number.parseInt(event.target.value, 10)
                          handlePageChange(
                            selected,
                            Number.isNaN(parsed) ? 0 : Math.max(0, parsed)
                          )
                        }}
                      />
                      <span>/ {selected.total_pages}</span>
                      <button
                        onClick={() =>
                          handlePageChange(selected, selected.current_page + 1)
                        }
                        aria-label="Increase current page"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  </div>
                  {showDetailCompletionPrompt && (
                    <div className="completion-prompt" role="status">
                      <span className="completion-badge">100%</span>
                      <span>
                        You’ve reached page {selected.total_pages}. Mark this book completed?
                      </span>
                      <div className="completion-actions">
                        <button
                          type="button"
                          className="primary-button completion-confirm"
                          onClick={() => void handleMarkCompleted(selected)}
                        >
                          Mark completed
                        </button>
                        <button
                          type="button"
                          className="quiet-button completion-dismiss"
                          onClick={() => setDismissedCompleteId(selected.id)}
                        >
                          Keep reading
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="detail-stats">
                  <span>
                    <BookMarked size={15} />
                    {selected.total_pages} pages
                  </span>
                  <span>
                    <Bookmark size={15} />
                    {captures.length} saved passages
                  </span>
                  <span>
                    <Layers3 size={15} />
                    {vocabulary.length} words collected
                  </span>
                </div>
              </div>
              <button
                className="detail-more"
                aria-label="More book actions"
                onClick={() => notify('Your reading progress is saved to Supabase.')}
              >
                <MoreHorizontal size={19} />
              </button>
            </div>
            <div className="detail-tabs" role="tablist" aria-label="Book notes">
              <button
                role="tab"
                aria-selected={tab === 'captures'}
                className={tab === 'captures' ? 'selected' : ''}
                onClick={() => setTab('captures')}
              >
                <Camera size={16} /> Captured pages{' '}
                <span className="tab-count">{captures.length}</span>
              </button>
              <button
                role="tab"
                aria-selected={tab === 'words'}
                className={tab === 'words' ? 'selected' : ''}
                onClick={() => setTab('words')}
              >
                <Layers3 size={16} /> Meanings{' '}
                <span className="tab-count">{vocabulary.length}</span>
              </button>
            </div>
            {tab === 'captures' ? (
              <CapturedPagesTab
                book={selected}
                captures={captures}
                loading={loadingDetail}
                onCaptureCreated={handleCaptureCreated}
                onDeleteCapture={handleDeleteCapture}
                onOpenLightbox={setLightbox}
                onNotify={notify}
              />
            ) : (
              <MeaningsTab
                book={selected}
                vocabulary={vocabulary}
                loading={loadingDetail}
                onWordAdded={handleWordAdded}
                onDeleteWord={handleDeleteWord}
                onNotify={notify}
              />
            )}
          </section>
        ) : activeNav === 'Captured Pages' ? (
          <section className="library-content">
            <div className="collection-head">
              <div>
                <span className="section-eyebrow">ALL SAVED MARGINALIA</span>
                <h2>
                  Captured pages{' '}
                  <span className="subtle-count">
                    {visibleGlobalCaptures.length.toString().padStart(2, '0')}
                  </span>
                </h2>
                <p>Click any saved page to jump straight to that book’s workspace.</p>
              </div>
              <button
                className="view-all-button"
                onClick={() => {
                  setActiveNav('My Bookshelf')
                  setSearch('')
                }}
              >
                Back to bookshelf <ArrowUpRight size={15} />
              </button>
            </div>

            {loadingBooks ? (
              <div className="empty-books">
                <Loader2 size={22} className="spin-icon" />
                <p>Loading captured pages...</p>
              </div>
            ) : visibleGlobalCaptures.length > 0 ? (
              <div className="capture-grid">
                {visibleGlobalCaptures.map((capture, index) => {
                  const sourceBook = booksById.get(capture.book_id)
                  return (
                    <div
                      key={capture.id}
                      role="button"
                      tabIndex={0}
                      className={`capture-card capture-card-global capture-card-${index % 3}`}
                      onClick={() => {
                        if (sourceBook) {
                          setSelected(sourceBook)
                          setTab('captures')
                        }
                      }}
                      onKeyDown={(event) => {
                        if ((event.key === 'Enter' || event.key === ' ') && sourceBook) {
                          event.preventDefault()
                          setSelected(sourceBook)
                          setTab('captures')
                        }
                      }}
                    >
                      <div className="capture-image-wrap">
                        <img
                          src={capture.image_url}
                          alt={`Captured page ${capture.page_number ?? ''}`}
                          className="capture-image"
                        />
                        {capture.page_number !== null && (
                          <span className="page-badge">p. {capture.page_number}</span>
                        )}
                        <div className="capture-card-controls">
                          <button
                            type="button"
                            className="capture-icon-action"
                            aria-label="Zoom captured page"
                            onClick={(event) => {
                              event.stopPropagation()
                              setLightbox(capture)
                            }}
                          >
                            <ZoomIn size={13} />
                          </button>
                          <button
                            type="button"
                            className="capture-delete-inline"
                            aria-label="Delete captured page"
                            disabled={deletingGlobalId === capture.id}
                            onClick={(event) => {
                              event.stopPropagation()
                              setDeletingGlobalId(capture.id)
                              void handleDeleteCapture(capture.id).finally(() =>
                                setDeletingGlobalId((prev) =>
                                  prev === capture.id ? null : prev
                                )
                              )
                            }}
                          >
                            {deletingGlobalId === capture.id ? (
                              <Loader2 size={13} className="spin-icon" />
                            ) : (
                              <Trash2 size={13} />
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="capture-note">
                        <span className="note-quote">“</span>
                        <p>{capture.note || 'Captured page'}</p>
                        <span className="capture-book-badge">
                          <BookOpen size={11} />
                          <span>{sourceBook?.title ?? 'Book workspace'}</span>
                          <ArrowUpRight size={11} />
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="empty-books">
                <Camera size={22} />
                <p>
                  {allCaptures.length === 0
                    ? 'No captured pages saved yet. Open a book to snap or upload a page.'
                    : 'No captured pages match your search.'}
                </p>
                <button
                  onClick={() => {
                    setActiveNav('My Bookshelf')
                    setSearch('')
                  }}
                >
                  Browse your bookshelf
                </button>
              </div>
            )}
          </section>
        ) : activeNav === 'Vocabulary Bank' ? (
          <section className="library-content">
            <div className="collection-head">
              <div>
                <span className="section-eyebrow">ACROSS EVERY BOOK</span>
                <h2>
                  Vocabulary bank{' '}
                  <span className="subtle-count">
                    {visibleGlobalVocab.length.toString().padStart(2, '0')}
                  </span>
                </h2>
                <p>Review collected meanings across your library or filter by book.</p>
              </div>
              <div className="global-vocab-toolbar">
                <select
                  aria-label="Filter vocabulary by book"
                  className="vocab-book-select"
                  value={vocabBookFilter}
                  onChange={(event) => setVocabBookFilter(event.target.value)}
                >
                  <option value="all">All books ({books.length})</option>
                  {books.map((book) => (
                    <option key={book.id} value={book.id}>
                      {book.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`flashcard-toggle ${globalFlashcards ? 'is-on' : ''}`}
                  onClick={() => {
                    setGlobalFlashcards((prev) => !prev)
                    setGlobalRevealedIds(new Set())
                  }}
                >
                  <span className="toggle-indicator" />
                  {globalFlashcards ? 'Flashcards on' : 'Flashcard mode'}
                  <ArrowUpRight size={14} />
                </button>
              </div>
            </div>

            {loadingBooks ? (
              <div className="empty-books">
                <Loader2 size={22} className="spin-icon" />
                <p>Loading vocabulary words...</p>
              </div>
            ) : visibleGlobalVocab.length > 0 ? (
              <div className={`vocab-grid global-vocab-grid ${globalFlashcards ? 'flashcards' : ''}`}>
                {visibleGlobalVocab.map((item, index) => {
                  const sourceBook = booksById.get(item.book_id)
                  const isRevealed = !globalFlashcards || globalRevealedIds.has(item.id)
                  return (
                    <article
                      key={item.id}
                      className={`vocab-card ${isRevealed ? 'revealed' : ''}`}
                      onClick={
                        globalFlashcards
                          ? () => {
                              setGlobalRevealedIds((prev) => {
                                const next = new Set(prev)
                                if (next.has(item.id)) next.delete(item.id)
                                else next.add(item.id)
                                return next
                              })
                            }
                          : undefined
                      }
                    >
                      <div className="vocab-card-top">
                        <span className="vocab-number">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="part-of-speech">
                          {item.part_of_speech || 'word'}
                        </span>
                        <div className="vocab-card-actions">
                          <button
                            type="button"
                            className="audio-button"
                            aria-label={`Hear pronunciation of ${item.word}`}
                            onClick={(event) => {
                              event.stopPropagation()
                              playWordAudio(item)
                            }}
                          >
                            <Volume2 size={15} />
                          </button>
                          <button
                            type="button"
                            className="vocab-delete-button"
                            aria-label={`Delete ${item.word}`}
                            disabled={deletingGlobalVocabId === item.id}
                            onClick={(event) => {
                              event.stopPropagation()
                              setDeletingGlobalVocabId(item.id)
                              void handleDeleteWord(item.id).finally(() =>
                                setDeletingGlobalVocabId((prev) =>
                                  prev === item.id ? null : prev
                                )
                              )
                            }}
                          >
                            {deletingGlobalVocabId === item.id ? (
                              <Loader2 size={14} className="spin-icon" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
                        </div>
                      </div>

                      <h4>{item.word}</h4>
                      <span className="phonetic">{item.phonetic || ''}</span>

                      {globalFlashcards && !isRevealed && (
                        <p className="flashcard-prompt">Click card to reveal definition</p>
                      )}

                      <div className="vocab-definition">
                        <p>{item.definition}</p>
                        {item.example_sentence && (
                          <blockquote>“{item.example_sentence}”</blockquote>
                        )}
                      </div>

                      {sourceBook && (
                        <button
                          type="button"
                          className="vocab-source-link"
                          onClick={(event) => {
                            event.stopPropagation()
                            setSelected(sourceBook)
                            setTab('words')
                          }}
                        >
                          <BookOpen size={12} />
                          <span>{sourceBook.title}</span>
                          <ArrowUpRight size={11} />
                        </button>
                      )}
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="empty-books">
                <Layers3 size={22} />
                <p>
                  {allVocabWords.length === 0
                    ? 'No vocabulary words saved yet. Open any book and look up a word on the Meanings tab.'
                    : 'No saved words match your current filter.'}
                </p>
                <button
                  onClick={() => {
                    setVocabBookFilter('all')
                    setSearch('')
                    if (allVocabWords.length === 0) {
                      setActiveNav('My Bookshelf')
                    }
                  }}
                >
                  {allVocabWords.length === 0 ? 'Browse your bookshelf' : 'Reset filters'}
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="library-content">
            <div className="collection-head">
              <div>
                <span className="section-eyebrow">YOUR CURRENT CHAPTER</span>
                <h2>
                  {activeNav === 'Wishlist'
                    ? 'On your reading list'
                    : activeNav === 'Currently Reading'
                      ? 'Currently reading'
                      : 'Your bookshelf'}{' '}
                  <span className="subtle-count">
                    {visibleBooks.length.toString().padStart(2, '0')}
                  </span>
                </h2>
                <p>
                  {activeNav === 'Wishlist'
                    ? 'Books waiting for their turn on your nightstand.'
                    : 'Pick up where you left off.'}
                </p>
              </div>
              <button
                className="view-all-button"
                onClick={() => {
                  setActiveNav('My Bookshelf')
                  setStatusFilter('all')
                  setCategory('All')
                  setShowAllBooks((prev) => !prev)
                }}
              >
                {isFilteredView ? 'Show top shelf' : 'View your library'}{' '}
                <ArrowUpRight size={15} />
              </button>
            </div>

            {loadError && (
              <div className="library-error-banner" role="alert">
                <span>{loadError}</span>
                <button type="button" onClick={() => void fetchLibrary(true)}>
                  Retry
                </button>
              </div>
            )}

            {loadingBooks ? (
              <div className="empty-books">
                <Loader2 size={22} className="spin-icon" />
                <p>Loading your bookshelf...</p>
              </div>
            ) : (
              <div className="books-grid">
                {displayedBooks.length > 0 ? (
                  displayedBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onOpen={() => {
                        setSelected(book)
                        setTab('captures')
                      }}
                      onChangePage={handlePageChange}
                      onMarkCompleted={(target) => void handleMarkCompleted(target)}
                    />
                  ))
                ) : (
                  <div className="empty-shelf-card">
                    <span className="empty-shelf-icon">
                      <BookOpen size={20} />
                    </span>
                    <p>
                      {books.length === 0
                        ? 'Your shelf is empty — add a book to start tracking pages, photos, and words'
                        : 'No books match your current search or filter.'}
                    </p>
                    <div className="empty-shelf-actions">
                      {books.length === 0 || search.trim() ? (
                        <button
                          type="button"
                          className="primary-button fancy-add-book"
                          onClick={() => openAddModal(search.trim())}
                        >
                          <span className="fancy-add-icon">
                            <Plus size={14} strokeWidth={2.5} />
                          </span>
                          <span>Add Book</span>
                          <ArrowUpRight size={14} className="fancy-add-arrow" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="primary-button"
                          onClick={() => {
                            setSearch('')
                            setStatusFilter('all')
                            setCategory('All')
                            setActiveNav('My Bookshelf')
                          }}
                        >
                          Show your full bookshelf
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="shelves-section">
              <div className="shelves-heading">
                <div>
                  <span className="section-eyebrow">SORTED THE WAY YOU THINK</span>
                  <h2>Book Categories</h2>
                  <p>Filter your shelf by reading status or topic.</p>
                </div>
                <button
                  className="icon-button grid-toggle"
                  aria-label="Show all categories"
                  title="Show all books"
                  onClick={() => {
                    setCategory('All')
                    notify('Showing all categories.')
                  }}
                >
                  <Grid2X2 size={16} />
                </button>
              </div>
              <div className="shelves-grid">
                {categories.map((item, index) => (
                  <button
                    key={item.name}
                    className={`shelf-card ${category === item.name ? 'shelf-active' : ''}`}
                    onClick={() => {
                      setCategory((prev) => (prev === item.name ? 'All' : item.name))
                      setActiveNav('My Bookshelf')
                    }}
                  >
                    <div className="shelf-thumb">
                      <span className={`mini-cover mini-cover-${index}`}>
                        <span />
                        <b>{item.kicker}</b>
                        <i>{String(item.count).padStart(2, '0')}</i>
                      </span>
                      <span className="shelf-arrow">
                        <ArrowUpRight size={14} />
                      </span>
                    </div>
                    <span className="shelf-name">{item.name}</span>
                    <span className="shelf-description">
                      {item.label} · {item.count} {item.count === 1 ? 'title' : 'titles'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="reading-note">
              <div className="note-icon">
                <Sparkles size={17} />
              </div>
              <div>
                <span className="section-eyebrow">A SMALL THOUGHT</span>
                <p>“A reader lives a thousand lives before he dies.”</p>
                <span className="note-byline">— George R. R. Martin</span>
              </div>
              <span className="note-decoration">✳</span>
            </div>
          </section>
        )}
        <footer className="page-footer">
          <span>MADE FOR SLOWER PAGES.</span>
          <span>
            YOUR LIBRARY, YOURS ALONE <span className="footer-dot">✳</span>
          </span>
        </footer>
      </main>

      <AddBookModal
        open={addModalOpen}
        initialQuery={addModalSeedQuery}
        onClose={() => setAddModalOpen(false)}
        onCreateBook={handleCreateBook}
      />

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.map(({ label, shortLabel, icon: Icon }) => {
          const isActive = activeNav === label && !selected
          const count =
            label === 'Captured Pages' && allCaptures.length > 0
              ? allCaptures.length
              : null
          return (
            <button
              key={label}
              type="button"
              className={`mobile-tab-item ${isActive ? 'active' : ''}`}
              onClick={() => navigate(label)}
            >
              <span className="mobile-tab-icon">
                <Icon size={17} />
                {count !== null && <span className="mobile-tab-badge">{count}</span>}
              </span>
              <span>{shortLabel}</span>
            </button>
          )
        })}
      </nav>

      {notice && (
        <div role="status" className="toast">
          <span className="toast-check">
            <Check size={14} />
          </span>
          {notice}
        </div>
      )}
      <PageCaptureLightbox
        capture={lightbox}
        bookTitle={
          lightbox
            ? (selected?.title ?? booksById.get(lightbox.book_id)?.title)
            : undefined
        }
        onClose={() => setLightbox(null)}
      />
    </div>
  )
}
