import { useState } from 'react'
import { Aviso, Dialogo, Input, Select, Textarea } from '../../components/ui'
import type { EstadoConservacao, Perfil } from '../../lib/database.types'
import { ROTULOS_CONSERVACAO } from '../ferramentas/modelo'
import { ESTADOS_CONSERVACAO } from '../estado/modelo'
import { useAtribuir, useDevolver, useLevantar } from './api'
import {
  entregaParaRpc,
  paraInputLocal,
  proximaEntrega,
  validarEntrega,
  type ModoEntrega,
} from './modelo'

export type TipoAcao = 'levantar' | 'atribuir' | 'transferir' | 'devolver'

type DialogoUtilizacaoProps = {
  tipo: TipoAcao
  ferramenta: { id: string; nome: string }
  /** Estado de conservação registado, mostrado como referência. */
  estadoAtual?: EstadoConservacao
  /** Quem tem a ferramenta neste momento (para não a transferir para a mesma pessoa). */
  posseId?: string | null
  /** Nome de quem tem a ferramenta neste momento. */
  posseNome?: string | null
  /** Contas ativas a quem se pode atribuir (atribuir e transferir). */
  utilizadores?: Perfil[]
  aoFechar: () => void
  aoConcluir: (mensagem: string) => void
}

/** Valor da lista de utilizadores para uma filial, agente ou departamento. */
const EXTERNO = '__externo__'

const TITULOS: Record<TipoAcao, string> = {
  levantar: 'Levantar ferramenta',
  atribuir: 'Atribuir a utilizador',
  transferir: 'Transferir para outro utilizador',
  devolver: 'Devolver ferramenta',
}

const CONFIRMAR: Record<TipoAcao, string> = {
  levantar: 'Levantar',
  atribuir: 'Atribuir',
  transferir: 'Transferir',
  devolver: 'Devolver',
}

/**
 * Diálogo único para as quatro operações. Montar apenas quando aberto,
 * para que o estado do formulário comece sempre limpo.
 */
export function DialogoUtilizacao({
  tipo,
  ferramenta,
  estadoAtual,
  posseId,
  posseNome,
  utilizadores = [],
  aoFechar,
  aoConcluir,
}: DialogoUtilizacaoProps) {
  const levantar = useLevantar()
  const atribuir = useAtribuir()
  const devolver = useDevolver()

  const [modo, setModo] = useState<ModoEntrega>('prevista')
  const [valor, setValor] = useState(() => paraInputLocal(proximaEntrega(new Date())))
  const [minimo] = useState(() => paraInputLocal(new Date()))
  const [utilizadorId, setUtilizadorId] = useState('')
  const [notas, setNotas] = useState('')
  const [erroEntrega, setErroEntrega] = useState<string>()
  const [estado, setEstado] = useState<EstadoConservacao | ''>('')
  const [erroEstado, setErroEstado] = useState<string>()
  const [erroUtilizador, setErroUtilizador] = useState<string>()
  const [erroNotas, setErroNotas] = useState<string>()
  const [erroGeral, setErroGeral] = useState<string>()

  const aProcessar = levantar.isPending || atribuir.isPending || devolver.isPending
  const precisaEntrega = tipo !== 'devolver'
  const precisaUtilizador = tipo === 'atribuir' || tipo === 'transferir'
  const candidatos = utilizadores.filter((u) => u.ativo && u.id !== posseId)
  const externo = precisaUtilizador && utilizadorId === EXTERNO
  const modoEfetivo: ModoEntrega = externo ? 'prevista' : modo

  function confirmar() {
    setErroGeral(undefined)

    if (tipo === 'devolver') {
      devolver.mutate(
        { ferramentaId: ferramenta.id, notas },
        {
          onSuccess: () => aoConcluir(`${ferramenta.nome} devolvida.`),
          onError: (e) => setErroGeral(e.message),
        },
      )
      return
    }

    const eEntrega = validarEntrega(modoEfetivo, valor, new Date())
    const eUtilizador = precisaUtilizador && !utilizadorId ? 'Escolha o utilizador.' : undefined
    const eEstado = !estado ? 'Indique o estado em que o equipamento se encontra.' : undefined
    const eNotas = externo && !notas.trim() ? 'Indique para onde vai a ferramenta e ao cuidado de quem.' : undefined
    setErroNotas(eNotas)
    setErroEntrega(eEntrega)
    setErroUtilizador(eUtilizador)
    setErroEstado(eEstado)
    if (eEntrega || eUtilizador || eEstado || eNotas || !estado) return

    const entrega = entregaParaRpc(modoEfetivo, valor)
    if (tipo === 'levantar') {
      levantar.mutate(
        { ferramentaId: ferramenta.id, entrega, notas, posseEsperada: posseId ?? null, estadoConservacao: estado },
        {
          onSuccess: () =>
            aoConcluir(
              posseId
                ? `${ferramenta.nome} passou para a sua posse. ${posseNome ?? 'A pessoa anterior'} deixa de a ter registada.`
                : `${ferramenta.nome} levantada. Fica registada na sua posse.`,
            ),
          onError: (e) => setErroGeral(e.message),
        },
      )
    } else {
      const nome = externo
        ? 'filial, agente ou departamento'
        : (candidatos.find((u) => u.id === utilizadorId)?.nome ?? 'utilizador')
      atribuir.mutate(
        { ferramentaId: ferramenta.id, utilizadorId: externo ? null : utilizadorId, externo, entrega, notas, posseEsperada: posseId ?? null, estadoConservacao: estado },
        {
          onSuccess: () => aoConcluir(`${ferramenta.nome} atribuída a ${nome}.`),
          onError: (e) => setErroGeral(e.message),
        },
      )
    }
  }

  return (
    <Dialogo
      aberto
      titulo={TITULOS[tipo]}
      textoConfirmar={CONFIRMAR[tipo]}
      aProcessar={aProcessar}
      aoConfirmar={confirmar}
      aoCancelar={aoFechar}
    >
      <p className="mb-4 font-semibold text-marinho">{ferramenta.nome}</p>
      <div className="flex flex-col gap-4">
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}

        {tipo === 'levantar' && posseId && (
          <Aviso tipo="info">
            Esta ferramenta está na posse de <strong>{posseNome ?? 'outra pessoa'}</strong>. Ao levantá-la, a posse passa
            para si e o registo dessa pessoa é fechado. Não precisa de passar pela ferramentaria.
          </Aviso>
        )}

        {precisaUtilizador && (
          <Select
            rotulo="Utilizador"
            obrigatorio
            value={utilizadorId}
            onChange={(e) => {
              setUtilizadorId(e.target.value)
              setErroUtilizador(undefined)
            }}
            erro={erroUtilizador}
          >
            <option value="">Escolher...</option>
            <option value={EXTERNO}>Filial/Agente/Departamento</option>
            {candidatos.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </Select>
        )}

        {precisaEntrega && (
          <>
            {!externo && (
              <Select rotulo="Devolução" value={modo} onChange={(e) => setModo(e.target.value as ModoEntrega)}>
                <option value="prevista">Data prevista</option>
                <option value="indeterminada">Indeterminada</option>
              </Select>
            )}
            {modoEfetivo === 'prevista' && (
              <Input
                rotulo="Data e hora previstas"
                obrigatorio={externo}
                ajuda={externo ? 'No dia previsto, o responsável e a gestão recebem um aviso automático.' : undefined}
                type="datetime-local"
                value={valor}
                min={minimo}
                onChange={(e) => setValor(e.target.value)}
                erro={erroEntrega}
              />
            )}
          </>
        )}

        {precisaEntrega && (
          <Select
            rotulo="Estado do equipamento"
            obrigatorio
            value={estado}
            onChange={(e) => {
              setEstado(e.target.value as EstadoConservacao | '')
              setErroEstado(undefined)
            }}
            erro={erroEstado}
            ajuda={estadoAtual ? `Último estado registado: ${ROTULOS_CONSERVACAO[estadoAtual]}.` : undefined}
          >
            <option value="">Escolher...</option>
            {ESTADOS_CONSERVACAO.map((e) => (
              <option key={e} value={e}>
                {ROTULOS_CONSERVACAO[e]}
              </option>
            ))}
          </Select>
        )}

        <Textarea
          rotulo={tipo === 'devolver' ? 'Notas sobre o estado ao devolver' : 'Notas'}
          value={notas}
          obrigatorio={externo}
          onChange={(e) => {
            setNotas(e.target.value)
            setErroNotas(undefined)
          }}
          erro={erroNotas}
          maxLength={1000}
          ajuda={
            externo
              ? 'Indique para onde vai a ferramenta e ao cuidado de quem.'
              : 'Opcional. Por exemplo, a obra ou o local onde vai ser usada.'
          }
          className="min-h-20"
        />
      </div>
    </Dialogo>
  )
}
