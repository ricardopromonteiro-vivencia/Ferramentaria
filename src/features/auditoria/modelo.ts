import { addDays, format, parseISO, startOfDay } from 'date-fns'
import { ROTULOS_PAPEL } from '../../app/navegacao'
import { formatarDataHoraCurta, formatarDataLocal } from '../../lib/datas'
import type { AcaoAuditoria, Database } from '../../lib/database.types'
import { formatarTamanho, ROTULOS_TIPO_ANEXO } from '../anexos/ficheiros'
import {
  formatarPeso,
  ROTULOS_CONSERVACAO,
  ROTULOS_DISPONIBILIDADE,
  ROTULOS_IDENTIFICACAO,
  ROTULOS_MOTIVO,
} from '../ferramentas/modelo'
import { ROTULOS_TIPO_ALERTA, ROTULOS_TIPO_EVENTO } from '../manutencao/modelo'

export type EntradaAuditoria = Database['public']['Tables']['auditoria']['Row'] & { total: number }

/** Nomes para mostrar no lugar dos identificadores guardados na auditoria. */
export type Resolvedores = {
  utilizador: (id: string) => string | undefined
  ferramenta: (id: string) => string | undefined
  categoria: (id: string) => string | undefined
}

export const ROTULOS_ENTIDADE: Record<string, string> = {
  ferramentas: 'Ferramentas',
  categorias: 'Categorias',
  perfis: 'Contas e papéis',
  anexos: 'Fotos e anexos',
  utilizacoes: 'Utilizações',
  eventos_manutencao: 'Manutenção',
  alertas_config: 'Alertas',
  reservas: 'Reservas',
}

const NOME_ENTIDADE: Record<string, string> = {
  ferramentas: 'a ferramenta',
  categorias: 'a categoria',
  perfis: 'a conta',
  anexos: 'o anexo',
  utilizacoes: 'a utilização',
  eventos_manutencao: 'o registo de manutenção',
  alertas_config: 'o alerta',
  reservas: 'a reserva',
}

export const ROTULOS_ACAO: Record<AcaoAuditoria, string> = {
  inserir: 'Criação',
  alterar: 'Alteração',
  remover: 'Remoção',
}

const VERBO: Record<AcaoAuditoria, string> = { inserir: 'criou', alterar: 'alterou', remover: 'removeu' }

const ROTULOS_CAMPO: Record<string, string> = {
  nome: 'Nome',
  categoria_id: 'Categoria',
  codigo_interno: 'Código interno',
  id_rastreamento: 'ID de rastreamento',
  tipo_identificacao: 'Tipo de identificação',
  local_fisico: 'Local físico',
  peso_kg: 'Peso',
  estado_conservacao: 'Estado de conservação',
  observacoes: 'Observações',
  disponibilidade: 'Disponibilidade',
  motivo_indisponibilidade: 'Motivo de indisponibilidade',
  nota_indisponibilidade: 'Nota de indisponibilidade',
  utilizador_em_posse: 'Na posse de',
  arquivada: 'Arquivada',
  email: 'Email',
  papel: 'Papel',
  ativo: 'Ativo',
  ferramenta_id: 'Ferramenta',
  tipo: 'Tipo',
  descricao: 'Descrição',
  mime: 'Formato',
  tamanho_bytes: 'Tamanho',
  utilizador_id: 'Utilizador',
  registado_por: 'Registado por',
  inicio: 'Início',
  fim: 'Fim',
  devolucao_prevista: 'Devolução prevista',
  indeterminada: 'Entrega indeterminada',
  externo: 'Filial, agente ou departamento',
  posse_externa: 'Posse externa',
  devolvido_em: 'Devolvida em',
  devolvido_por: 'Devolvida por',
  notas: 'Notas',
  notas_devolucao: 'Notas da devolução',
  data: 'Data',
  validade: 'Válido até',
  responsavel: 'Responsável',
  anexo_id: 'Documento',
  data_vencimento: 'Data de vencimento',
  dias_antecedencia: 'Dias de aviso',
  cancelada_em: 'Cancelada em',
  cancelada_por: 'Cancelada por',
}

/** Campos técnicos, sem interesse para quem lê a auditoria. */
const CAMPOS_OCULTOS = new Set([
  'id',
  'criado_em',
  'atualizado_em',
  'criado_por',
  'arquivada_em',
  'foto_path',
  'caminho',
  'caminho_miniatura',
  'bucket',
  'carregado_por',
  'largura',
  'altura',
])

const ORDEM_CAMPOS = Object.keys(ROTULOS_CAMPO)
const CAMPOS_UTILIZADOR = new Set([
  'utilizador_em_posse',
  'utilizador_id',
  'registado_por',
  'devolvido_por',
  'cancelada_por',
])
const CAMPOS_DATA_HORA = new Set(['inicio', 'fim', 'devolucao_prevista', 'devolvido_em', 'cancelada_em'])
const CAMPOS_DATA = new Set(['data', 'validade', 'data_vencimento'])

type Registo = Record<string, unknown>

const comoRegisto = (valor: unknown): Registo => (valor && typeof valor === 'object' ? (valor as Registo) : {})

function rotuloTipo(entidade: string, valor: string): string {
  if (entidade === 'anexos') return (ROTULOS_TIPO_ANEXO as Record<string, string>)[valor] ?? valor
  if (entidade === 'eventos_manutencao') return (ROTULOS_TIPO_EVENTO as Record<string, string>)[valor] ?? valor
  if (entidade === 'alertas_config') return (ROTULOS_TIPO_ALERTA as Record<string, string>)[valor] ?? valor
  return valor
}

/** Valor de um campo em linguagem corrente: nomes em vez de identificadores, rótulos em vez de códigos. */
export function formatarValor(entidade: string, campo: string, valor: unknown, res: Resolvedores): string {
  if (valor === null || valor === undefined || valor === '') return '-'
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não'
  if (Array.isArray(valor)) return valor.join(', ')

  const texto = String(valor)
  if (CAMPOS_UTILIZADOR.has(campo)) return res.utilizador(texto) ?? 'conta removida'
  if (campo === 'ferramenta_id') return res.ferramenta(texto) ?? 'ferramenta removida'
  if (campo === 'categoria_id') return res.categoria(texto) ?? 'categoria removida'
  if (campo === 'anexo_id') return 'Documento associado'
  if (CAMPOS_DATA_HORA.has(campo)) return formatarDataHoraCurta(texto)
  if (CAMPOS_DATA.has(campo)) return formatarDataLocal(texto)
  if (campo === 'peso_kg') return formatarPeso(Number(valor))
  if (campo === 'tamanho_bytes') return formatarTamanho(Number(valor))

  const mapas: Record<string, Record<string, string>> = {
    papel: ROTULOS_PAPEL,
    disponibilidade: ROTULOS_DISPONIBILIDADE,
    estado_conservacao: ROTULOS_CONSERVACAO,
    motivo_indisponibilidade: ROTULOS_MOTIVO,
    tipo_identificacao: ROTULOS_IDENTIFICACAO,
  }
  if (mapas[campo]) return mapas[campo][texto] ?? texto
  if (campo === 'tipo') return rotuloTipo(entidade, texto)
  return texto
}

export type LinhaDetalhe = { campo: string; antes?: string; depois?: string }

function visivel(campo: string): boolean {
  return !CAMPOS_OCULTOS.has(campo)
}

function ordenar(campos: string[]): string[] {
  const posicao = (c: string) => {
    const i = ORDEM_CAMPOS.indexOf(c)
    return i === -1 ? ORDEM_CAMPOS.length : i
  }
  return [...campos].sort((a, b) => posicao(a) - posicao(b) || a.localeCompare(b))
}

function rotuloCampo(campo: string): string {
  return ROTULOS_CAMPO[campo] ?? campo.charAt(0).toUpperCase() + campo.slice(1).replaceAll('_', ' ')
}

/**
 * O que mudou: na alteração, cada campo alterado com o valor antes e depois;
 * na criação, os valores iniciais; na remoção, os valores que existiam.
 */
export function linhasDetalhe(e: Pick<EntradaAuditoria, 'tabela' | 'acao' | 'antes' | 'depois' | 'campos_alterados'>, res: Resolvedores): LinhaDetalhe[] {
  const antes = comoRegisto(e.antes)
  const depois = comoRegisto(e.depois)
  const f = (campo: string, v: unknown) => formatarValor(e.tabela, campo, v, res)

  if (e.acao === 'alterar') {
    return ordenar((e.campos_alterados ?? []).filter(visivel)).map((campo) => ({
      campo: rotuloCampo(campo),
      antes: f(campo, antes[campo]),
      depois: f(campo, depois[campo]),
    }))
  }

  const fonte = e.acao === 'inserir' ? depois : antes
  const chave = e.acao === 'inserir' ? 'depois' : 'antes'
  return ordenar(Object.keys(fonte).filter((c) => visivel(c) && fonte[c] !== null && fonte[c] !== '')).map((campo) => ({
    campo: rotuloCampo(campo),
    [chave]: f(campo, fonte[campo]),
  }))
}

/** Identificação do registo, por exemplo "Berbequim (FER-0001)". */
export function descreverRegisto(e: Pick<EntradaAuditoria, 'tabela' | 'antes' | 'depois'>, res: Resolvedores): string {
  const d = { ...comoRegisto(e.antes), ...comoRegisto(e.depois) }
  const ferramenta = () => (typeof d.ferramenta_id === 'string' ? res.ferramenta(d.ferramenta_id) : undefined) ?? 'ferramenta removida'
  const pessoa = () => (typeof d.utilizador_id === 'string' ? res.utilizador(d.utilizador_id) : undefined) ?? 'conta removida'
  const tipo = (mapa: Record<string, string>) => mapa[String(d.tipo)] ?? String(d.tipo)

  switch (e.tabela) {
    case 'ferramentas':
      return `${d.nome} (${d.codigo_interno})`
    case 'categorias':
      return String(d.nome)
    case 'perfis':
      return `${d.nome} (${d.email})`
    case 'anexos':
      return `${d.nome} em ${ferramenta()}`
    case 'utilizacoes':
    case 'reservas':
      return `${ferramenta()}, ${pessoa()}`
    case 'eventos_manutencao':
      return `${tipo(ROTULOS_TIPO_EVENTO).toLowerCase()} em ${ferramenta()}`
    case 'alertas_config':
      return `${tipo(ROTULOS_TIPO_ALERTA).toLowerCase()} em ${ferramenta()}`
    default:
      return String(e.tabela)
  }
}

/** "Ana Costa alterou a ferramenta Berbequim (FER-0001)". */
export function descreverEntrada(e: EntradaAuditoria, res: Resolvedores): string {
  const autor = e.autor_nome ?? 'Sistema'
  const entidade = NOME_ENTIDADE[e.tabela] ?? e.tabela
  return `${autor} ${VERBO[e.acao]} ${entidade} ${descreverRegisto(e, res)}`
}

// ---------------------------------------------------------------------
// Filtros e paginação
// ---------------------------------------------------------------------

export const TAMANHO_PAGINA = 25

export type FiltroAuditoria = {
  /** "2026-12-01" */
  desde: string
  ate: string
  tabela: string
  acao: string
  autor: string
  ferramenta: string
}

export const FILTRO_AUDITORIA_INICIAL: FiltroAuditoria = {
  desde: '',
  ate: '',
  tabela: '',
  acao: '',
  autor: '',
  ferramenta: '',
}

/** Argumentos da consulta: o dia final é inclusivo (até ao fim desse dia, na hora local). */
export function argumentosAuditoria(filtro: FiltroAuditoria, pagina: number) {
  return {
    p_desde: filtro.desde ? startOfDay(parseISO(filtro.desde)).toISOString() : null,
    p_ate: filtro.ate ? startOfDay(addDays(parseISO(filtro.ate), 1)).toISOString() : null,
    p_tabela: filtro.tabela || null,
    p_acao: filtro.acao || null,
    p_autor: filtro.autor || null,
    p_ferramenta: filtro.ferramenta || null,
    p_limite: TAMANHO_PAGINA,
    p_desvio: pagina * TAMANHO_PAGINA,
  }
}

export function totalPaginas(total: number): number {
  return Math.max(1, Math.ceil(total / TAMANHO_PAGINA))
}

export function haFiltros(filtro: FiltroAuditoria): boolean {
  return Object.values(filtro).some(Boolean)
}

/** "15/12/2026 14:30:05", com segundos para distinguir alterações seguidas. */
export function dataHoraAuditoria(iso: string): string {
  return format(new Date(iso), 'dd/MM/yyyy HH:mm:ss')
}
