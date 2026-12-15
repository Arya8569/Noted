'use client'

import { useEffect, useRef, useState } from 'react'
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react'
import type { PageCapture } from '@/src/services/libraryService'

interface PageCaptureLightboxProps {
  capture: PageCapture | null
  bookTitle?: string
  onClose: () => void
}

const MIN_ZOOM = 1
const MAX_ZOOM = 3.5
const ZOOM_STEP = 0.5

export default function PageCaptureLightbox({
  capture,
  bookTitle,
  onClose,
}: PageCaptureLightboxProps) {
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 })

  useEffect(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setDragging(false)
  }, [capture?.id])

  useEffect(() => {
    if (!capture) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      } else if (event.key === '+' || event.key === '=') {
        setZoom((prev) => Math.min(MAX_ZOOM, Number((prev + ZOOM_STEP).toFixed(2))))
      } else if (event.key === '-') {
        setZoom((prev) => {
          const next = Math.max(MIN_ZOOM, Number((prev - ZOOM_STEP).toFixed(2)))
          if (next === 1) setPan({ x: 0, y: 0 })
          return next
        })
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [capture, onClose])

  if (!capture) return null

  const zoomIn = () => {
    setZoom((prev) => Math.min(MAX_ZOOM, Number((prev + ZOOM_STEP).toFixed(2))))
  }

  const zoomOut = () => {
    setZoom((prev) => {
      const next = Math.max(MIN_ZOOM, Number((prev - ZOOM_STEP).toFixed(2)))
      if (next === 1) setPan({ x: 0, y: 0 })
      return next
    })
  }

  const resetZoom = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (event.deltaY < 0) {
      zoomIn()
    } else {
      zoomOut()
    }
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return
    setDragging(true)
    dragStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      panX: pan.x,
      panY: pan.y,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || zoom <= 1) return
    setPan({
      x: dragStartRef.current.panX + (event.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (event.clientY - dragStartRef.current.y),
    })
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setDragging(false)
    event.currentTarget.releasePointerCapture(event.pointerId)
  }

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`Captured page ${capture.page_number ?? ''}`}
      onClick={onClose}
    >
      <div className="lightbox-toolbar" onClick={(event) => event.stopPropagation()}>
        <div className="lightbox-zoom-controls">
          <button
            type="button"
            className="lightbox-tool-btn"
            aria-label="Zoom out"
            onClick={zoomOut}
            disabled={zoom <= MIN_ZOOM}
          >
            <ZoomOut size={16} />
          </button>
          <span className="lightbox-zoom-level">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="lightbox-tool-btn"
            aria-label="Zoom in"
            onClick={zoomIn}
            disabled={zoom >= MAX_ZOOM}
          >
            <ZoomIn size={16} />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              className="lightbox-tool-btn"
              aria-label="Reset zoom"
              onClick={resetZoom}
            >
              <RotateCcw size={15} />
            </button>
          )}
        </div>
        <button
          type="button"
          className="lightbox-close"
          aria-label="Close preview"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>

      <div
        className={`lightbox-stage ${zoom > 1 ? 'is-zoomed' : ''} ${dragging ? 'is-dragging' : ''}`}
        onClick={(event) => event.stopPropagation()}
        onWheel={handleWheel}
        onDoubleClick={() => {
          if (zoom > 1) {
            resetZoom()
          } else {
            setZoom(2)
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <img
          src={capture.image_url}
          alt={`Captured page ${capture.page_number ?? ''}: ${capture.note ?? ''}`}
          draggable={false}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
        />
      </div>

      <div className="lightbox-caption" onClick={(event) => event.stopPropagation()}>
        <span>
          {bookTitle ? `${bookTitle.toUpperCase()} · ` : ''}
          PAGE {capture.page_number ?? '—'} · {zoom > 1 ? 'Drag to pan · Double-click to reset' : 'Double-click or scroll to zoom'}
        </span>
        <p>{capture.note || 'Captured page note'}</p>
      </div>
    </div>
  )
}
