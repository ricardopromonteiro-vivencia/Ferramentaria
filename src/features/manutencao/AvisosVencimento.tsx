import { useState } from 'react'
import { Aviso } from '../../components/ui'
import { formatarDataLocal } from '../../lib/datas'
import { useAlertasFerramenta } from './api'
import { descreverPrazo, estadoAlerta, ROTULOS_TIPO_ALERTA } from './modelo'

/** Avisos no topo da ficha: alertas vencidos ou a vencer, para quem vai usar a ferramenta. */
export function AvisosVencimento({ ferramentaId }: { ferramentaId: string }) {
  const [hoje] = useState(() => new Date())
  const { data = [] } = useAlertasFerramenta(ferramentaId)

  const avisos = data
    .filter((a) => a.ativo)
    .map((a) => ({ alerta: a, ...estadoAlerta(a, hoje) }))
    .filter((a) => a.nivel !== 'em_dia')

  if (avisos.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      {avisos.map(({ alerta, nivel, dias }) => (
        <Aviso key={alerta.id} tipo={nivel === 'vencido' ? 'erro' : 'info'}>
          <strong>{ROTULOS_TIPO_ALERTA[alerta.tipo]}:</strong> {descreverPrazo(dias).toLowerCase()} (
          {formatarDataLocal(alerta.data_vencimento)}).
        </Aviso>
      ))}
    </div>
  )
}
