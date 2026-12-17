import type { Papel } from '../lib/database.types'

export type { Papel }

export const ROTULOS_PAPEL: Record<Papel, string> = {
  utilizador: 'Utilizador',
  responsavel: 'Responsável',
  administrador: 'Administrador',
}

export type ItemNavegacao = {
  rota: string
  rotulo: string
  /** Rótulo curto para o menu inferior do telemóvel. */
  rotuloCurto?: string
  papeis: Papel[]
  /** Mostrar no menu inferior do telemóvel. */
  principalMovel?: boolean
}

const TODOS: Papel[] = ['utilizador', 'responsavel', 'administrador']
export const GESTAO: Papel[] = ['responsavel', 'administrador']

/** Administrador ou responsável. */
export function eGestor(papel: Papel | undefined): boolean {
  return papel !== undefined && GESTAO.includes(papel)
}

export const NAVEGACAO: ItemNavegacao[] = [
  { rota: '/', rotulo: 'Início', papeis: TODOS, principalMovel: true },
  { rota: '/ferramentas', rotulo: 'Ferramentas', papeis: TODOS, principalMovel: true },
  { rota: '/ler', rotulo: 'Ler código', rotuloCurto: 'Ler', papeis: TODOS, principalMovel: true },
  {
    rota: '/minhas',
    rotulo: 'As minhas ferramentas',
    rotuloCurto: 'Minhas',
    papeis: TODOS,
    principalMovel: true,
  },
  { rota: '/reservas', rotulo: 'Reservas', papeis: TODOS },
  { rota: '/notificacoes', rotulo: 'Notificações', papeis: TODOS },
  { rota: '/painel', rotulo: 'Dashboard', papeis: GESTAO },
  { rota: '/vencimentos', rotulo: 'A vencer e vencidos', papeis: GESTAO },
  { rota: '/etiquetas', rotulo: 'Etiquetas', papeis: GESTAO },
  { rota: '/exportar', rotulo: 'Exportar dados', papeis: GESTAO },
  { rota: '/auditoria', rotulo: 'Auditoria', papeis: GESTAO },
  { rota: '/utilizadores', rotulo: 'Utilizadores', papeis: ['administrador'] },
  { rota: '/ajuda', rotulo: 'Ajuda', papeis: TODOS },
  { rota: '/perfil', rotulo: 'O meu perfil', papeis: TODOS },
]

export function navegacaoPara(papel: Papel): ItemNavegacao[] {
  return NAVEGACAO.filter((i) => i.papeis.includes(papel))
}
