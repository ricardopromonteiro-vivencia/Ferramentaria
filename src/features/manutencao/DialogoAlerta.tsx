import { useState } from 'react'
import { Aviso, Dialogo, Input, Select } from '../../components/ui'
import { formatarData } from '../../lib/datas'
import type { AlertaConfig, TipoAlerta } from '../../lib/database.types'
import { useGuardarAlerta } from './api'
import {
  DIAS_AVISO_POR_DEFEITO,
  datasDeAviso,
  formatarDias,
  lerDias,
  ROTULOS_TIPO_ALERTA,
} from './modelo'

const TIPOS: TipoAlerta[] = ['inspecao', 'licenca', 'manutencao', 'calibracao']

type DialogoAlertaProps = {
  ferramenta: { id: string; nome: string }
  /** Alerta a editar; vazio para criar. */
  alerta?: AlertaConfig
  /** Tipos que a ferramenta já tem (cada tipo só pode existir uma vez). */
  tiposUsados: TipoAlerta[]
  aoFechar: () => void
  aoConcluir: (mensagem: string) => void
}

/** Criar ou editar um alerta. Montar apenas quando aberto, para o formulário começar limpo. */
export function DialogoAlerta({ ferramenta, alerta, tiposUsados, aoFechar, aoConcluir }: DialogoAlertaProps) {
  const guardar = useGuardarAlerta()
  const livres = TIPOS.filter((t) => !tiposUsados.includes(t))
  const [tipo, setTipo] = useState<TipoAlerta>(alerta?.tipo ?? livres[0] ?? 'inspecao')
  const [data, setData] = useState(alerta?.data_vencimento ?? '')
  const [diasTexto, setDiasTexto] = useState((alerta?.dias_antecedencia ?? DIAS_AVISO_POR_DEFEITO).join(', '))
  const [ativo, setAtivo] = useState(alerta?.ativo ?? true)
  const [erros, setErros] = useState<{ data?: string; dias?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()

  const dias = lerDias(diasTexto)
  const pre = data && dias.dias ? datasDeAviso(data, dias.dias) : null

  function confirmar() {
    setErroGeral(undefined)
    const novos = {
      data: data ? undefined : 'Indique a data de vencimento.',
      dias: dias.erro,
    }
    setErros(novos)
    if (novos.data || !dias.dias) return
    guardar.mutate(
      { id: alerta?.id, ferramentaId: ferramenta.id, tipo, dataVencimento: data, dias: dias.dias, ativo },
      {
        onSuccess: () =>
          aoConcluir(
            alerta
              ? `Alerta de ${ROTULOS_TIPO_ALERTA[tipo].toLowerCase()} atualizado.`
              : `Alerta de ${ROTULOS_TIPO_ALERTA[tipo].toLowerCase()} criado.`,
          ),
        onError: (e) => setErroGeral(e.message),
      },
    )
  }

  return (
    <Dialogo
      aberto
      titulo={alerta ? 'Editar alerta' : 'Novo alerta'}
      textoConfirmar={alerta ? 'Guardar' : 'Criar alerta'}
      aProcessar={guardar.isPending}
      aoConfirmar={confirmar}
      aoCancelar={aoFechar}
    >
      <p className="mb-4 font-semibold text-marinho">{ferramenta.nome}</p>
      <div className="flex flex-col gap-4">
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}
        <Select
          rotulo="Tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoAlerta)}
          disabled={Boolean(alerta)}
          ajuda={alerta ? undefined : livres.length === 0 ? 'Todos os tipos já têm alerta.' : undefined}
        >
          {(alerta ? TIPOS : livres).map((t) => (
            <option key={t} value={t}>
              {ROTULOS_TIPO_ALERTA[t]}
            </option>
          ))}
        </Select>
        <Input
          rotulo="Data de vencimento"
          obrigatorio
          type="date"
          value={data}
          onChange={(e) => setData(e.target.value)}
          erro={erros.data}
        />
        <Input
          rotulo="Avisar com antecedência (dias)"
          value={diasTexto}
          onChange={(e) => setDiasTexto(e.target.value)}
          erro={erros.dias}
          inputMode="numeric"
          ajuda="Números separados por vírgulas, por exemplo 30, 15, 7. Também se avisa no dia do vencimento."
        />
        {pre && (
          <p className="text-sm text-texto-suave">
            Avisos a {formatarDias(dias.dias!)} e no dia: {pre.map((d) => formatarData(d)).join(', ')}.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={ativo}
            onChange={(e) => setAtivo(e.target.checked)}
            className="h-4 w-4 accent-marinho"
          />
          Alerta ativo
        </label>
      </div>
    </Dialogo>
  )
}
