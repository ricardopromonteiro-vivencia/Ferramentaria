export type Estado = 'disponivel' | 'em_uso' | 'reservado' | 'indisponivel' | 'a_vencer'

export const ROTULOS_ESTADO: Record<Estado, string> = {
  disponivel: 'Disponível',
  em_uso: 'Em uso',
  reservado: 'Reservado',
  indisponivel: 'Indisponível',
  a_vencer: 'A vencer',
}
