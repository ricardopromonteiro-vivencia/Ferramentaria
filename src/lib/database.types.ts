/**
 * Tipos da base de dados.
 * Escritos à mão para acompanhar as migrações em supabase/migrations.
 * Podem ser gerados automaticamente com:
 *   npx supabase gen types typescript --project-id winbvnfguubvjxohtcpo > src/lib/database.types.ts
 */

export type Papel = 'utilizador' | 'responsavel' | 'administrador'
export type Disponibilidade = 'disponivel' | 'em_uso' | 'indisponivel'
export type MotivoIndisponibilidade = 'em_reparacao' | 'abatida' | 'perdida' | 'incompleta'
export type EstadoConservacao = 'novo' | 'bom' | 'razoavel' | 'mau'
export type TipoIdentificacao = 'qr' | 'barras' | 'nfc'
export type AcaoAuditoria = 'inserir' | 'alterar' | 'remover'
export type TipoAnexo = 'foto' | 'certificado' | 'manual' | 'outro'
export type TipoEventoEstado = 'disponibilidade' | 'conservacao'
export type TipoEventoManutencao = 'renovacao' | 'reparacao' | 'inspecao' | 'licenca' | 'calibracao'
export type TipoAlerta = 'inspecao' | 'licenca' | 'manutencao' | 'calibracao'
export type TipoNotificacao =
  | 'vencimento'
  | 'atraso'
  | 'conflito_reserva'
  | 'transferencia'
  | 'teste'
  | 'devolucao_prevista'

export type Json = string | number | boolean | null | { [k: string]: Json | undefined } | Json[]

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
      categorias: {
        Row: {
          id: string
          nome: string
          criado_em: string
          atualizado_em: string
        }
        Insert: { nome: string }
        Update: { nome?: string }
        Relationships: []
      }
      ferramentas: {
        Row: {
          id: string
          nome: string
          categoria_id: string
          codigo_interno: string
          id_rastreamento: string | null
          tipo_identificacao: TipoIdentificacao | null
          local_fisico: string
          peso_kg: number | null
          estado_conservacao: EstadoConservacao
          observacoes: string | null
          disponibilidade: Disponibilidade
          motivo_indisponibilidade: MotivoIndisponibilidade | null
          nota_indisponibilidade: string | null
          utilizador_em_posse: string | null
          /** A ferramenta está numa filial, agente ou departamento (utilizador_em_posse é quem atribuiu). */
          posse_externa: boolean
          dono_id: string | null
          foto_path: string | null
          arquivada: boolean
          arquivada_em: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          nome: string
          categoria_id: string
          codigo_interno: string
          id_rastreamento?: string | null
          tipo_identificacao?: TipoIdentificacao | null
          local_fisico: string
          peso_kg?: number | null
          estado_conservacao?: EstadoConservacao
          observacoes?: string | null
          dono_id?: string | null
        }
        Update: {
          nome?: string
          categoria_id?: string
          codigo_interno?: string
          id_rastreamento?: string | null
          tipo_identificacao?: TipoIdentificacao | null
          local_fisico?: string
          peso_kg?: number | null
          observacoes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ferramentas_categoria_id_fkey'
            columns: ['categoria_id']
            isOneToOne: false
            referencedRelation: 'categorias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ferramentas_utilizador_em_posse_fkey'
            columns: ['utilizador_em_posse']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ferramentas_dono_id_fkey'
            columns: ['dono_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ferramentas_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      anexos: {
        Row: {
          id: string
          ferramenta_id: string
          tipo: TipoAnexo
          nome: string
          descricao: string | null
          bucket: 'fotos' | 'anexos'
          caminho: string
          caminho_miniatura: string | null
          mime: string
          tamanho_bytes: number | null
          largura: number | null
          altura: number | null
          carregado_por: string | null
          criado_em: string
        }
        Insert: {
          ferramenta_id: string
          tipo: TipoAnexo
          nome: string
          descricao?: string | null
          bucket: 'fotos' | 'anexos'
          caminho: string
          caminho_miniatura?: string | null
          mime: string
          tamanho_bytes?: number | null
          largura?: number | null
          altura?: number | null
        }
        Update: { descricao?: string | null }
        Relationships: [
          {
            foreignKeyName: 'anexos_ferramenta_id_fkey'
            columns: ['ferramenta_id']
            isOneToOne: false
            referencedRelation: 'ferramentas'
            referencedColumns: ['id']
          },
        ]
      }
      utilizacoes: {
        Row: {
          id: string
          ferramenta_id: string
          utilizador_id: string
          registado_por: string | null
          inicio: string
          devolucao_prevista: string | null
          indeterminada: boolean
          /** Atribuída a uma filial, agente ou departamento (utilizador_id é quem atribuiu). */
          externo: boolean
          devolvido_em: string | null
          devolvido_por: string | null
          notas: string | null
          notas_devolucao: string | null
          criado_em: string
        }
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: 'utilizacoes_ferramenta_id_fkey'
            columns: ['ferramenta_id']
            isOneToOne: false
            referencedRelation: 'ferramentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'utilizacoes_utilizador_id_fkey'
            columns: ['utilizador_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      historico_estado: {
        Row: {
          id: string
          ferramenta_id: string
          tipo: TipoEventoEstado
          estado_anterior: string | null
          estado_novo: string
          motivo: MotivoIndisponibilidade | null
          nota: string | null
          autor_id: string | null
          criado_em: string
        }
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: 'historico_estado_ferramenta_id_fkey'
            columns: ['ferramenta_id']
            isOneToOne: false
            referencedRelation: 'ferramentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'historico_estado_autor_id_fkey'
            columns: ['autor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      eventos_manutencao: {
        Row: {
          id: string
          ferramenta_id: string
          tipo: TipoEventoManutencao
          data: string
          validade: string | null
          responsavel: string | null
          notas: string | null
          anexo_id: string | null
          registado_por: string | null
          criado_em: string
        }
        Insert: never
        Update: {
          data?: string
          validade?: string | null
          responsavel?: string | null
          notas?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'eventos_manutencao_ferramenta_id_fkey'
            columns: ['ferramenta_id']
            isOneToOne: false
            referencedRelation: 'ferramentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'eventos_manutencao_anexo_id_fkey'
            columns: ['anexo_id']
            isOneToOne: false
            referencedRelation: 'anexos'
            referencedColumns: ['id']
          },
        ]
      }
      alertas_config: {
        Row: {
          id: string
          ferramenta_id: string
          tipo: TipoAlerta
          data_vencimento: string
          dias_antecedencia: number[]
          ativo: boolean
          criado_por: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          ferramenta_id: string
          tipo: TipoAlerta
          data_vencimento: string
          dias_antecedencia?: number[]
          ativo?: boolean
        }
        Update: {
          data_vencimento?: string
          dias_antecedencia?: number[]
          ativo?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'alertas_config_ferramenta_id_fkey'
            columns: ['ferramenta_id']
            isOneToOne: false
            referencedRelation: 'ferramentas'
            referencedColumns: ['id']
          },
        ]
      }
      reservas: {
        Row: {
          id: string
          ferramenta_id: string
          utilizador_id: string
          inicio: string
          fim: string
          notas: string | null
          cancelada_em: string | null
          cancelada_por: string | null
          criado_em: string
        }
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: 'reservas_ferramenta_id_fkey'
            columns: ['ferramenta_id']
            isOneToOne: false
            referencedRelation: 'ferramentas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reservas_utilizador_id_fkey'
            columns: ['utilizador_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      notificacoes: {
        Row: {
          id: string
          destinatario_id: string
          tipo: TipoNotificacao
          titulo: string
          corpo: string
          url: string | null
          ferramenta_id: string | null
          chave: string
          criada_em: string
          lida_em: string | null
          push_enviado_em: string | null
          push_tentativas: number
        }
        Insert: never
        Update: never
        Relationships: []
      }
      push_subscricoes: {
        // O endereço e as chaves do dispositivo nunca chegam ao cliente
        Row: {
          id: string
          utilizador_id: string
          agente: string | null
          criada_em: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      auditoria: {
        Row: {
          id: number
          tabela: string
          registo_id: string
          acao: AcaoAuditoria
          antes: Json | null
          depois: Json | null
          campos_alterados: string[] | null
          autor_id: string | null
          autor_nome: string | null
          autor_email: string | null
          criado_em: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      dashboard_utilizacao: { Args: { p_desde: string; p_ate: string }; Returns: Json }
      papel_atual: { Args: Record<string, never>; Returns: Papel | null }
      e_ativo: { Args: Record<string, never>; Returns: boolean }
      e_gestor: { Args: Record<string, never>; Returns: boolean }
      e_admin: { Args: Record<string, never>; Returns: boolean }
      ferramenta_tem_historico: { Args: { p_id: string }; Returns: boolean }
      remover_ferramenta: { Args: { p_id: string }; Returns: 'removida' | 'arquivada' }
      definir_dono_ferramenta: { Args: { p_ferramenta: string; p_dono: string | null }; Returns: undefined }
      arquivar_ferramenta: { Args: { p_id: string }; Returns: undefined }
      restaurar_ferramenta: { Args: { p_id: string }; Returns: undefined }
      definir_foto_principal: { Args: { p_anexo: string }; Returns: undefined }
      levantar_ferramenta: {
        Args: {
          p_ferramenta: string
          p_devolucao_prevista?: string | null
          p_indeterminada?: boolean
          p_notas?: string | null
          p_posse_esperada?: string | null
          p_estado_conservacao?: EstadoConservacao | null
        }
        Returns: string
      }
      atribuir_ferramenta: {
        Args: {
          p_ferramenta: string
          p_utilizador?: string | null
          p_devolucao_prevista?: string | null
          p_indeterminada?: boolean
          p_notas?: string | null
          p_posse_esperada?: string | null
          p_estado_conservacao?: EstadoConservacao | null
          p_externo?: boolean
        }
        Returns: string
      }
      devolver_ferramenta: { Args: { p_ferramenta: string; p_notas?: string | null }; Returns: undefined }
      marcar_indisponivel: {
        Args: { p_ferramenta: string; p_motivo: MotivoIndisponibilidade; p_nota: string }
        Returns: undefined
      }
      tornar_disponivel: { Args: { p_ferramenta: string; p_nota?: string | null }; Returns: undefined }
      registar_evento_manutencao: {
        Args: {
          p_ferramenta: string
          p_tipo: TipoEventoManutencao
          p_data: string
          p_validade?: string | null
          p_responsavel?: string | null
          p_notas?: string | null
          p_anexo?: string | null
          p_atualizar_alerta?: boolean
        }
        Returns: string
      }
      listar_auditoria: {
        Args: {
          p_desde?: string | null
          p_ate?: string | null
          p_tabela?: string | null
          p_acao?: string | null
          p_autor?: string | null
          p_ferramenta?: string | null
          p_limite?: number
          p_desvio?: number
        }
        Returns: Array<Database['public']['Tables']['auditoria']['Row'] & { total: number }>
      }
      guardar_subscricao_push: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string; p_agente?: string | null }
        Returns: string
      }
      remover_subscricao_push: { Args: { p_endpoint: string }; Returns: undefined }
      marcar_notificacoes_lidas: { Args: { p_ids?: string[] | null }; Returns: number }
      enviar_notificacao_teste: { Args: Record<string, never>; Returns: string }
      criar_reserva: {
        Args: { p_ferramenta: string; p_inicio: string; p_fim: string; p_notas?: string | null }
        Returns: string
      }
      cancelar_reserva: { Args: { p_reserva: string }; Returns: undefined }
      registar_conservacao: {
        Args: { p_ferramenta: string; p_estado: EstadoConservacao; p_nota?: string | null }
        Returns: undefined
      }
    }
    Enums: {
      papel: Papel
      disponibilidade: Disponibilidade
      motivo_indisponibilidade: MotivoIndisponibilidade
      estado_conservacao: EstadoConservacao
      tipo_identificacao: TipoIdentificacao
      tipo_anexo: TipoAnexo
    }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Perfil = Database['public']['Tables']['perfis']['Row']
export type Categoria = Database['public']['Tables']['categorias']['Row']
export type FerramentaRow = Database['public']['Tables']['ferramentas']['Row']
export type FerramentaInsert = Database['public']['Tables']['ferramentas']['Insert']
export type Anexo = Database['public']['Tables']['anexos']['Row']
export type EventoManutencaoRow = Database['public']['Tables']['eventos_manutencao']['Row']
export type Notificacao = Database['public']['Tables']['notificacoes']['Row']
export type Reserva = Database['public']['Tables']['reservas']['Row']
export type AlertaConfig = Database['public']['Tables']['alertas_config']['Row']
export type HistoricoEstado = Database['public']['Tables']['historico_estado']['Row']
export type Utilizacao = Database['public']['Tables']['utilizacoes']['Row']
export type RegistoAuditoria = Database['public']['Tables']['auditoria']['Row']
