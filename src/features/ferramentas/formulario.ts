import type { EstadoConservacao, FerramentaInsert, FerramentaRow, TipoIdentificacao } from '../../lib/database.types'

/** Valores do formulário, sempre em texto (como vêm dos campos). */
export type ValoresFerramenta = {
  nome: string
  categoria_id: string
  codigo_interno: string
  id_rastreamento: string
  tipo_identificacao: TipoIdentificacao | ''
  local_fisico: string
  peso: string
  estado_conservacao: EstadoConservacao
  observacoes: string
  /** Vazio: ferramenta da ferramentaria. Preenchido: ferramenta pessoal desse utilizador. */
  dono_id: string
}

export type ErrosFerramenta = Partial<Record<keyof ValoresFerramenta, string>>

export const VALORES_VAZIOS: ValoresFerramenta = {
  nome: '',
  categoria_id: '',
  codigo_interno: '',
  id_rastreamento: '',
  tipo_identificacao: '',
  local_fisico: '',
  peso: '',
  estado_conservacao: 'bom',
  observacoes: '',
  dono_id: '',
}

/** Local guardado nas ferramentas pessoais, que não ficam na ferramentaria. */
export const LOCAL_POSSE_PERMANENTE = 'Posse permanente'

export function valoresDe(f: FerramentaRow): ValoresFerramenta {
  return {
    nome: f.nome,
    categoria_id: f.categoria_id,
    codigo_interno: f.codigo_interno,
    id_rastreamento: f.id_rastreamento ?? '',
    tipo_identificacao: f.tipo_identificacao ?? '',
    local_fisico: f.local_fisico,
    peso: f.peso_kg == null ? '' : String(f.peso_kg).replace('.', ','),
    estado_conservacao: f.estado_conservacao,
    observacoes: f.observacoes ?? '',
    dono_id: f.dono_id ?? '',
  }
}

/** Aceita vírgula ou ponto decimal. Devolve null se vazio e NaN se inválido. */
export function lerPeso(texto: string): number | null {
  const v = texto.trim().replace(/\s/g, '')
  if (!v) return null
  if (!/^\d+([.,]\d+)?$/.test(v)) return Number.NaN
  return Number(v.replace(',', '.'))
}

export function validarFerramenta(v: ValoresFerramenta): ErrosFerramenta {
  const erros: ErrosFerramenta = {}
  if (!v.nome.trim()) erros.nome = 'Indique o nome.'
  else if (v.nome.trim().length > 150) erros.nome = 'Máximo de 150 caracteres.'
  if (!v.categoria_id) erros.categoria_id = 'Escolha a categoria.'
  if (!v.codigo_interno.trim()) erros.codigo_interno = 'Indique o código interno.'
  else if (v.codigo_interno.trim().length > 50) erros.codigo_interno = 'Máximo de 50 caracteres.'
  if (!v.local_fisico.trim() && !v.dono_id) erros.local_fisico = 'Indique onde a ferramenta é guardada.'
  else if (!v.dono_id && v.local_fisico.trim() === LOCAL_POSSE_PERMANENTE)
    erros.local_fisico = 'Indique onde a ferramenta é guardada.'
  else if (v.local_fisico.trim().length > 120) erros.local_fisico = 'Máximo de 120 caracteres.'
  if (v.tipo_identificacao && !v.id_rastreamento.trim())
    erros.id_rastreamento = 'Indique o valor do código ou tag, ou retire o tipo de identificação.'
  if (v.id_rastreamento.trim().length > 200) erros.id_rastreamento = 'Máximo de 200 caracteres.'
  const peso = lerPeso(v.peso)
  if (peso !== null && (Number.isNaN(peso) || peso <= 0)) erros.peso = 'Peso inválido. Use, por exemplo, 2,5.'
  if (v.observacoes.length > 4000) erros.observacoes = 'Máximo de 4000 caracteres.'
  return erros
}

export function paraBaseDados(v: ValoresFerramenta): FerramentaInsert {
  const id = v.id_rastreamento.trim()
  return {
    nome: v.nome.trim(),
    categoria_id: v.categoria_id,
    codigo_interno: v.codigo_interno.trim(),
    id_rastreamento: id || null,
    tipo_identificacao: id && v.tipo_identificacao ? v.tipo_identificacao : null,
    local_fisico: v.local_fisico.trim() || LOCAL_POSSE_PERMANENTE,
    peso_kg: lerPeso(v.peso),
    estado_conservacao: v.estado_conservacao,
    observacoes: v.observacoes.trim() || null,
    dono_id: v.dono_id || null,
  }
}

/** Traduz violações de unicidade para o campo certo do formulário. */
export function erroUnicidade(mensagem: string): ErrosFerramenta | null {
  if (mensagem.includes('ferramentas_codigo_unico'))
    return { codigo_interno: 'Já existe uma ferramenta com este código interno.' }
  if (mensagem.includes('ferramentas_rastreamento_unico'))
    return { id_rastreamento: 'Este código ou tag já está associado a outra ferramenta.' }
  return null
}
