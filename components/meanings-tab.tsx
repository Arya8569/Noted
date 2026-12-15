'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Layers3,
  Loader2,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import {
  addVocabWord,
  DuplicateVocabWordError,
  type Book,
  type VocabWord,
} from '@/src/services/libraryService'

interface DictionaryPhonetic {
  text?: string
  audio?: string
}

interface DictionaryDefinition {
  definition?: string
  example?: string
}

interface DictionaryMeaning {
  partOfSpeech?: string
  definitions?: DictionaryDefinition[]
}

interface DictionaryEntry {
  word?: string
  phonetic?: string
  phonetics?: DictionaryPhonetic[]
  meanings?: DictionaryMeaning[]
}

interface ParsedLookupResult {
  word: string
  phonetic: string | null
  audioUrl: string | null
  partOfSpeech: string | null
  definition: string
  exampleSentence: string | null
}

interface MeaningsTabProps {
  book: Book
  vocabulary: VocabWord[]
  loading?: boolean
  onWordAdded: (word: VocabWord) => void
  onDeleteWord: (vocabId: string) => Promise<void>
  onNotify: (message: string) => void
}

function normalizeAudioUrl(raw?: string): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  return trimmed.replace(/^http:\/\//i, 'https://')
}

function extractDictionaryData(
  entries: DictionaryEntry[],
  fallbackWord: string
): ParsedLookupResult | null {
  for (const entry of entries) {
    const meanings = entry.meanings ?? []
    for (const meaning of meanings) {
      const defs = meaning.definitions ?? []
      const primary = defs.find((d) => Boolean(d.definition?.trim()))
      if (!primary?.definition) continue

      const phonetic =
        entry.phonetic?.trim() ||
        entry.phonetics?.find((p) => Boolean(p.text?.trim()))?.text?.trim() ||
        null

      const rawAudio = entry.phonetics?.find((p) => Boolean(p.audio?.trim()))?.audio
      const audioUrl = normalizeAudioUrl(rawAudio)

      const exampleSentence =
        primary.example?.trim() ||
        defs.find((d) => Boolean(d.example?.trim()))?.example?.trim() ||
        null

      return {
        word: entry.word?.trim() || fallbackWord,
        phonetic,
        audioUrl,
        partOfSpeech: meaning.partOfSpeech?.trim() || null,
        definition: primary.definition.trim(),
        exampleSentence,
      }
    }
  }
  return null
}

export function playWordAudio(item: VocabWord): void {
  if (item.audio_url) {
    const audio = new Audio(item.audio_url)
    void audio.play().catch(() => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(item.word))
      }
    })
    return
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(item.word))
  }
}

export default function MeaningsTab({
  book,
  vocabulary,
  loading = false,
  onWordAdded,
  onDeleteWord,
  onNotify,
}: MeaningsTabProps) {
  const [wordInput, setWordInput] = useState('')
  const [lookingUp, setLookingUp] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [flashcards, setFlashcards] = useState(false)
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set())
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const cardRefs = useRef<Record<string, HTMLElement | null>>({})
  const highlightTimerRef = useRef<number | null>(null)

  useEffect(() => {
    setWordInput('')
    setLookupError(null)
    setRevealedIds(new Set())
    setHighlightedId(null)
  }, [book.id])

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  const focusExistingCard = (existing: VocabWord) => {
    setHighlightedId(existing.id)
    setRevealedIds((prev) => new Set(prev).add(existing.id))
    cardRefs.current[existing.id]?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current)
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId((prev) => (prev === existing.id ? null : prev))
    }, 2400)
    onNotify(`“${existing.word}” is already saved for this book.`)
  }

  const handleLookupSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalized = wordInput.trim().toLowerCase()
    if (!normalized || lookingUp) return

    setLookupError(null)

    const existing = vocabulary.find(
      (item) => item.word.trim().toLowerCase() === normalized
    )
    if (existing) {
      focusExistingCard(existing)
      return
    }

    setLookingUp(true)
    try {
      const endpoint = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(normalized)}`
      const response = await fetch(endpoint)

      if (response.status === 404) {
        setLookupError(
          `No dictionary entry found for “${normalized}”. Check the spelling or try its base word.`
        )
        return
      }
      if (!response.ok) {
        throw new Error(`Dictionary service returned ${response.status}`)
      }

      const payload = (await response.json()) as DictionaryEntry[]
      const parsed = Array.isArray(payload)
        ? extractDictionaryData(payload, normalized)
        : null

      if (!parsed) {
        setLookupError(
          `No usable definition was found for “${normalized}”. Try another word.`
        )
        return
      }

      const saved = await addVocabWord({
        book_id: book.id,
        word: parsed.word,
        phonetic: parsed.phonetic,
        audio_url: parsed.audioUrl,
        part_of_speech: parsed.partOfSpeech,
        definition: parsed.definition,
        example_sentence: parsed.exampleSentence,
      })

      onWordAdded(saved)
      setWordInput('')
      onNotify(`Saved “${saved.word}” to your vocabulary bank.`)
    } catch (err) {
      if (err instanceof DuplicateVocabWordError) {
        const duplicate = vocabulary.find(
          (item) => item.word.trim().toLowerCase() === normalized
        )
        if (duplicate) {
          focusExistingCard(duplicate)
        } else {
          onNotify(err.message)
        }
        return
      }
      setLookupError(
        err instanceof Error
          ? err.message
          : `Could not look up “${normalized}” right now.`
      )
    } finally {
      setLookingUp(false)
    }
  }

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const handleDelete = async (
    event: React.MouseEvent<HTMLButtonElement>,
    vocabId: string
  ) => {
    event.stopPropagation()
    setDeletingId(vocabId)
    try {
      await onDeleteWord(vocabId)
    } finally {
      setDeletingId((prev) => (prev === vocabId ? null : prev))
    }
  }

  return (
    <div className="vocab-section">
      <div className="vocab-top">
        <div>
          <span className="section-eyebrow">WORDS WORTH KEEPING</span>
          <h3>
            Your vocabulary bank{' '}
            <span className="subtle-count">({vocabulary.length})</span>
          </h3>
          <p>Type any unfamiliar word and press Enter for instant lookup.</p>
        </div>
        <button
          type="button"
          className={`flashcard-toggle ${flashcards ? 'is-on' : ''}`}
          onClick={() => {
            setFlashcards((prev) => !prev)
            setRevealedIds(new Set())
          }}
        >
          <span className="toggle-indicator" />
          {flashcards ? 'Flashcards on' : 'Flashcard mode'}
          <ArrowUpRight size={14} />
        </button>
      </div>

      <form className="word-entry vocab-sticky-bar" onSubmit={handleLookupSubmit}>
        <span className="word-entry-icon">
          {lookingUp ? <Loader2 size={16} className="spin-icon" /> : <Plus size={17} />}
        </span>
        <input
          aria-label="Look up and add a word to vocabulary"
          placeholder="Type an unfamiliar word and press Enter to look up..."
          value={wordInput}
          onChange={(event) => {
            setWordInput(event.target.value)
            if (lookupError) setLookupError(null)
          }}
        />
        <button type="submit" disabled={lookingUp || !wordInput.trim()}>
          {lookingUp ? 'Looking up...' : 'Look up'}
          <ArrowUpRight size={14} />
        </button>
      </form>

      {lookupError && (
        <div className="vocab-lookup-status" role="status">
          <AlertCircle size={15} />
          <span>{lookupError}</span>
          <button
            type="button"
            aria-label="Dismiss lookup message"
            onClick={() => setLookupError(null)}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {loading ? (
        <div className="empty-books">
          <Loader2 size={22} className="spin-icon" />
          <p>Loading vocabulary words...</p>
        </div>
      ) : vocabulary.length > 0 ? (
        <div className={`vocab-grid ${flashcards ? 'flashcards' : ''}`}>
          {vocabulary.map((item, index) => {
            const isRevealed = !flashcards || revealedIds.has(item.id)
            const isHighlighted = highlightedId === item.id
            return (
              <article
                key={item.id}
                ref={(el) => {
                  cardRefs.current[item.id] = el
                }}
                className={`vocab-card ${isRevealed ? 'revealed' : ''} ${isHighlighted ? 'vocab-card-highlight' : ''}`}
                onClick={flashcards ? () => toggleReveal(item.id) : undefined}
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
                      title={
                        item.audio_url
                          ? 'Play dictionary audio'
                          : 'Speak word'
                      }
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
                      disabled={deletingId === item.id}
                      onClick={(event) => void handleDelete(event, item.id)}
                    >
                      {deletingId === item.id ? (
                        <Loader2 size={14} className="spin-icon" />
                      ) : (
                        <Trash2 size={14} />
                      )}
                    </button>
                  </div>
                </div>

                <h4>{item.word}</h4>
                <span className="phonetic">{item.phonetic || ''}</span>

                {flashcards && !isRevealed && (
                  <p className="flashcard-prompt">Click card to reveal definition</p>
                )}

                <div className="vocab-definition">
                  <p>{item.definition}</p>
                  {item.example_sentence && (
                    <blockquote>“{item.example_sentence}”</blockquote>
                  )}
                </div>

                <span className="vocab-source">
                  <BookOpen size={13} />
                  {book.title}
                </span>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="empty-books">
          <Layers3 size={22} />
          <p>No vocabulary words saved for this book yet. Type a word above to look it up.</p>
        </div>
      )}
    </div>
  )
}
