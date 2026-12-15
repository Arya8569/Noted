'use client'

import { useEffect, useRef, useState } from 'react'
import imageCompression from 'browser-image-compression'
import { ArrowUpRight, Camera, Loader2, Trash2 } from 'lucide-react'
import {
  uploadAndCreatePageCapture,
  type Book,
  type PageCapture,
} from '@/src/services/libraryService'

interface CapturedPagesTabProps {
  book: Book
  captures: PageCapture[]
  loading?: boolean
  onCaptureCreated: (capture: PageCapture) => void
  onDeleteCapture: (captureId: string) => Promise<void>
  onOpenLightbox: (capture: PageCapture) => void
  onNotify: (message: string) => void
}

export default function CapturedPagesTab({
  book,
  captures,
  loading = false,
  onCaptureCreated,
  onDeleteCapture,
  onOpenLightbox,
  onNotify,
}: CapturedPagesTabProps) {
  const [pageNumberInput, setPageNumberInput] = useState(
    book.current_page > 0 ? String(book.current_page) : ''
  )
  const [noteInput, setNoteInput] = useState('')
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setPageNumberInput(book.current_page > 0 ? String(book.current_page) : '')
    setNoteInput('')
  }, [book.id])

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.type.startsWith('image/')) {
      onNotify('Please select an image file to capture a page.')
      return
    }

    const parsedPage = pageNumberInput.trim()
      ? Number.parseInt(pageNumberInput, 10)
      : null
    const validPageNumber =
      parsedPage !== null && !Number.isNaN(parsedPage) && parsedPage >= 0
        ? parsedPage
        : null

    setUploading(true)
    try {
      const compressedFile = await imageCompression(file, {
        maxSizeMB: 0.4,
        maxWidthOrHeight: 1400,
        useWebWorker: false,
      })

      const created = await uploadAndCreatePageCapture({
        bookId: book.id,
        file: compressedFile,
        pageNumber: validPageNumber,
        note: noteInput.trim() || null,
        fileName: file.name,
      })

      onCaptureCreated(created)
      setNoteInput('')
      onNotify('Page photo compressed and saved to your bookshelf.')
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not upload page capture.'
      )
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (
    event: React.MouseEvent<HTMLButtonElement>,
    captureId: string
  ) => {
    event.stopPropagation()
    setDeletingId(captureId)
    try {
      await onDeleteCapture(captureId)
    } finally {
      setDeletingId((prev) => (prev === captureId ? null : prev))
    }
  }

  return (
    <div className="capture-section">
      <div className="section-heading capture-heading">
        <div>
          <span className="section-eyebrow">YOUR PERSONAL MARGINALIA</span>
          <h3>
            Captured pages <span className="subtle-count">({captures.length})</span>
          </h3>
          <p>Snap physical pages and keep margin notes alongside this book.</p>
        </div>
        <div className="capture-actions">
          <button
            type="button"
            className="primary-button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? (
              <>
                <Loader2 size={15} className="spin-icon-light" />
                Compressing &amp; uploading...
              </>
            ) : (
              <>
                <Camera size={16} />
                Snap / Upload Page
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            className="sr-only"
            type="file"
            accept="image/*"
            capture="environment"
            aria-label="Snap or upload a photo of a book page"
            onChange={(event) => void handleFileChange(event)}
          />
        </div>
      </div>

      <div className="capture-composer">
        <label className="capture-page-field">
          <span>Page #</span>
          <input
            type="number"
            min={0}
            placeholder="Optional"
            aria-label="Page number (optional)"
            value={pageNumberInput}
            onChange={(event) => setPageNumberInput(event.target.value)}
          />
        </label>
        <label className="capture-note-field">
          <span>Margin note</span>
          <input
            type="text"
            placeholder="Optional note or favorite quote before snapping..."
            aria-label="Capture note (optional)"
            value={noteInput}
            onChange={(event) => setNoteInput(event.target.value)}
          />
        </label>
      </div>

      {loading ? (
        <div className="empty-books">
          <Loader2 size={22} className="spin-icon" />
          <p>Loading captured pages...</p>
        </div>
      ) : captures.length > 0 ? (
        <div className="capture-grid">
          {captures.map((capture, index) => (
            <div
              key={capture.id}
              role="button"
              tabIndex={0}
              className={`capture-card capture-card-${index % 3}`}
              onClick={() => onOpenLightbox(capture)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onOpenLightbox(capture)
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
                <button
                  type="button"
                  className="capture-delete"
                  aria-label="Delete captured page"
                  disabled={deletingId === capture.id}
                  onClick={(event) => void handleDelete(event, capture.id)}
                >
                  {deletingId === capture.id ? (
                    <Loader2 size={13} className="spin-icon" />
                  ) : (
                    <Trash2 size={13} />
                  )}
                </button>
                <span className="capture-zoom">
                  <ArrowUpRight size={16} />
                </span>
              </div>
              <div className="capture-note">
                <span className="note-quote">“</span>
                <p>{capture.note || 'Captured page'}</p>
                <span className="note-meta">{book.title}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-books">
          <Camera size={22} />
          <p>No captured pages saved for this book yet.</p>
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            Snap or upload your first page
          </button>
        </div>
      )}
    </div>
  )
}
