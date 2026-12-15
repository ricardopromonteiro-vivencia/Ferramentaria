import type { Session } from '@supabase/supabase-js'
import { vi } from 'vitest'
import type { EstadoAuth } from '../auth/contexto'
import type { Perfil } from '../lib/database.types'

export function perfilTeste(parcial: Partial<Perfil> = {}): Perfil {
  return {
    id: 'u1',
    nome: 'Ana Teste',
    email: 'ana@exemplo.pt',
    papel: 'utilizador',
    ativo: true,
    criado_em: '2026-01-01T00:00:00Z',
    atualizado_em: '2026-01-01T00:00:00Z',
    ...parcial,
  }
}

export const sessaoTeste = { user: { id: 'u1' } } as unknown as Session

export function authTeste(parcial: Partial<EstadoAuth> = {}): EstadoAuth {
  return {
    aCarregar: false,
    sessao: sessaoTeste,
    perfil: perfilTeste(),
    erroPerfil: null,
    emRecuperacao: false,
    entrar: vi.fn().mockResolvedValue(undefined),
    registar: vi.fn().mockResolvedValue({ confirmacaoPendente: true }),
    sair: vi.fn().mockResolvedValue(undefined),
    pedirRecuperacao: vi.fn().mockResolvedValue(undefined),
    definirPalavraPasse: vi.fn().mockResolvedValue(undefined),
    recarregarPerfil: vi.fn().mockResolvedValue(undefined),
    ...parcial,
  }
}
