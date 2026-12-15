import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const BOOK_PAGES_BUCKET = 'book-pages' as const

export type BookStatus = 'reading' | 'completed' | 'wishlist'

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      books: {
        Row: {
          id: string
          title: string
          author: string | null
          cover_url: string | null
          status: BookStatus
          current_page: number
          total_pages: number
          category: string | null
          created_at: string
        }
        Insert: {
          id?: string
          title: string
          author?: string | null
          cover_url?: string | null
          status?: BookStatus
          current_page?: number
          total_pages?: number
          category?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          author?: string | null
          cover_url?: string | null
          status?: BookStatus
          current_page?: number
          total_pages?: number
          category?: string | null
          created_at?: string
        }
        Relationships: []
      }
      page_captures: {
        Row: {
          id: string
          book_id: string
          image_url: string
          page_number: number | null
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          book_id: string
          image_url: string
          page_number?: number | null
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          book_id?: string
          image_url?: string
          page_number?: number | null
          note?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'page_captures_book_id_fkey'
            columns: ['book_id']
            isOneToOne: false
            referencedRelation: 'books'
            referencedColumns: ['id']
          },
        ]
      }
      vocab_bank: {
        Row: {
          id: string
          book_id: string
          word: string
          phonetic: string | null
          audio_url: string | null
          part_of_speech: string | null
          definition: string
          example_sentence: string | null
          created_at: string
        }
        Insert: {
          id?: string
          book_id: string
          word: string
          phonetic?: string | null
          audio_url?: string | null
          part_of_speech?: string | null
          definition: string
          example_sentence?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          book_id?: string
          word?: string
          phonetic?: string | null
          audio_url?: string | null
          part_of_speech?: string | null
          definition?: string
          example_sentence?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'vocab_bank_book_id_fkey'
            columns: ['book_id']
            isOneToOne: false
            referencedRelation: 'books'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type TypedSupabaseClient = SupabaseClient<Database>

let cachedClient: TypedSupabaseClient | null = null

/**
 * Returns a singleton typed Supabase client configured from Next.js public env vars.
 * Validates configuration on access so static builds without `.env.local` do not crash at import time.
 */
export function getSupabaseClient(): TypedSupabaseClient {
  if (cachedClient) {
    return cachedClient
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      'Missing Supabase environment variables. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) in .env.local.'
    )
  }

  cachedClient = createClient<Database>(supabaseUrl, supabaseKey)
  return cachedClient
}

/**
 * Lazily initialized Supabase client proxy for ergonomic imports (`import { supabase } from ...`).
 */
export const supabase: TypedSupabaseClient = new Proxy({} as TypedSupabaseClient, {
  get(_target, prop) {
    const client = getSupabaseClient()
    const value = Reflect.get(client, prop, client)
    return typeof value === 'function' ? value.bind(client) : value
  },
})
