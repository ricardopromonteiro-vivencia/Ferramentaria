import type { Ferramenta } from '../features/ferramentas/modelo'

export function ferramentaTeste(parcial: Partial<Ferramenta> = {}): Ferramenta {
  return {
    id: 'f1',
    nome: 'Berbequim',
    categoria_id: 'c1',
    codigo_interno: 'FER-0001',
    id_rastreamento: null,
    tipo_identificacao: null,
    local_fisico: 'Armário A1',
    peso_kg: null,
    estado_conservacao: 'bom',
    observacoes: null,
    disponibilidade: 'disponivel',
    motivo_indisponibilidade: null,
    nota_indisponibilidade: null,
    utilizador_em_posse: null,
    posse_externa: false,
    dono_id: null,
    foto_path: null,
    arquivada: false,
    arquivada_em: null,
    criado_por: null,
    criado_em: '2026-12-01T10:00:00Z',
    atualizado_em: '2026-12-01T10:00:00Z',
    categoria: { id: 'c1', nome: 'Elétricas' },
    posse: null,
    dono: null,
    ...parcial,
  }
}
