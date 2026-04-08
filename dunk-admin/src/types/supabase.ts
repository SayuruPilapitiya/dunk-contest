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
      players: {
        Row: {
          id: string
          name: string
        }
        Insert: {
          id?: string
          name: string
        }
        Update: {
          id?: string
          name?: string
        }
      }
      rounds: {
        Row: {
          id: string
          name: string
          active: boolean
          current_player_id: string | null
        }
        Insert: {
          id?: string
          name: string
          active?: boolean
          current_player_id?: string | null
        }
        Update: {
          id?: string
          name?: string
          active?: boolean
          current_player_id?: string | null
        }
      }
      round_players: {
        Row: {
          id: string
          round_id: string
          player_id: string
        }
        Insert: {
          id?: string
          round_id: string
          player_id: string
        }
        Update: {
          id?: string
          round_id?: string
          player_id?: string
        }
      }
      scores: {
        Row: {
          id: string
          round_id: string
          player_id: string
          average_score: number
        }
        Insert: {
          id?: string
          round_id: string
          player_id: string
          average_score: number
        }
        Update: {
          id?: string
          round_id?: string
          player_id?: string
          average_score?: number
        }
      }
      live_scores: {
        Row: {
          id: string
          round_id: string
          player_id: string
          score: number
          created_at: string
        }
        Insert: {
          id?: string
          round_id: string
          player_id: string
          score: number
          created_at?: string
        }
        Update: {
          id?: string
          round_id?: string
          player_id?: string
          score?: number
          created_at?: string
        }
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
