import { format, parseISO } from 'date-fns'
import { pt } from 'date-fns/locale/pt'

/** "15 de dezembro de 2026, 14:30" */
export function formatarDataHora(iso: string | Date): string {
  return format(new Date(iso), "d 'de' MMMM 'de' yyyy, HH:mm", { locale: pt })
}

/** Data sem hora ("2026-12-15") em formato português, sem desvios de fuso horário. */
export function formatarDataLocal(dia: string): string {
  return format(parseISO(dia), 'dd/MM/yyyy', { locale: pt })
}

/** "15/12/2026 14:30" */
export function formatarDataHoraCurta(iso: string | Date): string {
  return format(new Date(iso), 'dd/MM/yyyy HH:mm', { locale: pt })
}

/** "15/12/2026" */
export function formatarData(iso: string | Date): string {
  return format(new Date(iso), 'dd/MM/yyyy', { locale: pt })
}
