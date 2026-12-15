/**
 * Tipos da base de dados.
 * Escritos à mão para acompanhar as migrações em supabase/migrations.
 * Podem ser gerados automaticamente com:
 *   npx supabase gen types typescript --project-id winbvnfguubvjxohtcpo > src/lib/database.types.ts
 */

export type Papel = 'utilizador' | 'responsavel' | 'administrador'

export type Database = {
  public: {
    Tables: {
      perfis: {
        Row: {
          id: string
          nome: string
          email: string
          papel: Papel
          ativo: boolean
          criado_em: string
          atualizado_em: string
        }
        Insert: never
        Update: {
          nome?: string
          papel?: Papel
          ativo?: boolean
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      papel_atual: { Args: Record<string, never>; Returns: Papel | null }
      e_ativo: { Args: Record<string, never>; Returns: boolean }
      e_gestor: { Args: Record<string, never>; Returns: boolean }
      e_admin: { Args: Record<string, never>; Returns: boolean }
    }
    Enums: { papel: Papel }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Perfil = Database['public']['Tables']['perfis']['Row']
