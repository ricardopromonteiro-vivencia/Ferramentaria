import { useState } from 'react'
import { Aviso, Dialogo, Select, Textarea } from '../../components/ui'
import type { EstadoConservacao, MotivoIndisponibilidade } from '../../lib/database.types'
import {
  ROTULOS_CONSERVACAO,
  ROTULOS_MOTIVO,
  type Ferramenta,
} from '../ferramentas/modelo'
import { useMarcarIndisponivel, useRegistarConservacao, useTornarDisponivel } from './api'
import { ESTADOS_CONSERVACAO, MOTIVOS, validarIndisponivel } from './modelo'

export type TipoAcaoEstado = 'indisponivel' | 'disponivel' | 'conservacao'

type DialogoEstadoProps = {
  tipo: TipoAcaoEstado
  ferramenta: Ferramenta
  aoFechar: () => void
  aoConcluir: (mensagem: string) => void
}

const TITULOS: Record<TipoAcaoEstado, string> = {
  indisponivel: 'Marcar como indisponível',
  disponivel: 'Tornar disponível',
  conservacao: 'Registar estado de conservação',
}

/** Diálogo único para as três operações. Montar apenas quando aberto, para o formulário começar limpo. */
export function DialogoEstado({ tipo, ferramenta: f, aoFechar, aoConcluir }: DialogoEstadoProps) {
  const marcar = useMarcarIndisponivel()
  const tornar = useTornarDisponivel()
  const conservacao = useRegistarConservacao()

  const [motivo, setMotivo] = useState<MotivoIndisponibilidade | ''>(f.motivo_indisponibilidade ?? '')
  const [estado, setEstado] = useState<EstadoConservacao | ''>('')
  const [nota, setNota] = useState(tipo === 'indisponivel' ? (f.nota_indisponibilidade ?? '') : '')
  const [erros, setErros] = useState<{ motivo?: string; nota?: string; estado?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()

  const aProcessar = marcar.isPending || tornar.isPending || conservacao.isPending
  const jaIndisponivel = f.disponibilidade === 'indisponivel'

  function confirmar() {
    setErroGeral(undefined)
    const falha = (e: Error) => setErroGeral(e.message)

    if (tipo === 'indisponivel') {
      const e = validarIndisponivel(motivo, nota)
      setErros(e)
      if (e.motivo || e.nota || motivo === '') return
      marcar.mutate(
        { ferramentaId: f.id, motivo, nota },
        {
          onSuccess: () =>
            aoConcluir(
              jaIndisponivel
                ? `${f.nome}: motivo atualizado para ${ROTULOS_MOTIVO[motivo].toLowerCase()}.`
                : `${f.nome} marcada como indisponível (${ROTULOS_MOTIVO[motivo].toLowerCase()}).`,
            ),
          onError: falha,
        },
      )
    } else if (tipo === 'disponivel') {
      tornar.mutate(
        { ferramentaId: f.id, nota },
        { onSuccess: () => aoConcluir(`${f.nome} voltou a ficar disponível.`), onError: falha },
      )
    } else {
      if (!estado) {
        setErros({ estado: 'Escolha o estado de conservação.' })
        return
      }
      setErros({})
      conservacao.mutate(
        { ferramentaId: f.id, estado, nota },
        {
          onSuccess: () => aoConcluir(`Estado de conservação de ${f.nome}: ${ROTULOS_CONSERVACAO[estado].toLowerCase()}.`),
          onError: falha,
        },
      )
    }
  }

  return (
    <Dialogo
      aberto
      titulo={jaIndisponivel && tipo === 'indisponivel' ? 'Alterar motivo de indisponibilidade' : TITULOS[tipo]}
      textoConfirmar={tipo === 'indisponivel' ? (jaIndisponivel ? 'Guardar' : 'Marcar indisponível') : tipo === 'disponivel' ? 'Tornar disponível' : 'Registar'}
      perigo={tipo === 'indisponivel'}
      aProcessar={aProcessar}
      aoConfirmar={confirmar}
      aoCancelar={aoFechar}
    >
      <p className="mb-4 font-semibold text-marinho">{f.nome}</p>
      <div className="flex flex-col gap-4">
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}

        {tipo === 'indisponivel' && (
          <>
            {f.disponibilidade === 'em_uso' && (
              <Aviso tipo="info">
                Esta ferramenta está na posse de <strong>{f.posse?.nome ?? 'um utilizador'}</strong>. Ao marcá-la como
                indisponível, a devolução é registada automaticamente.
              </Aviso>
            )}
            <Select
              rotulo="Motivo"
              obrigatorio
              value={motivo}
              onChange={(e) => setMotivo(e.target.value as MotivoIndisponibilidade | '')}
              erro={erros.motivo}
            >
              <option value="">Escolher...</option>
              {MOTIVOS.map((m) => (
                <option key={m} value={m}>
                  {ROTULOS_MOTIVO[m]}
                </option>
              ))}
            </Select>
            <Textarea
              rotulo="Nota"
              obrigatorio
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              erro={erros.nota}
              maxLength={2000}
              ajuda="Explique porquê. Por exemplo, o que está avariado ou onde foi vista pela última vez."
            />
          </>
        )}

        {tipo === 'disponivel' && (
          <>
            {f.nota_indisponibilidade && (
              <p className="text-sm text-texto-suave">Nota atual: {f.nota_indisponibilidade}</p>
            )}
            <Textarea rotulo="Nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={2000} ajuda="Opcional. Por exemplo, a reparação concluída." />
          </>
        )}

        {tipo === 'conservacao' && (
          <>
            <Select
              rotulo="Novo estado"
              obrigatorio
              value={estado}
              onChange={(e) => setEstado(e.target.value as EstadoConservacao | '')}
              erro={erros.estado}
              ajuda={`Atual: ${ROTULOS_CONSERVACAO[f.estado_conservacao]}.`}
            >
              <option value="">Escolher...</option>
              {ESTADOS_CONSERVACAO.filter((e) => e !== f.estado_conservacao).map((e) => (
                <option key={e} value={e}>
                  {ROTULOS_CONSERVACAO[e]}
                </option>
              ))}
            </Select>
            <Textarea rotulo="Nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={2000} ajuda="Opcional. Por exemplo, o desgaste observado." />
          </>
        )}
      </div>
    </Dialogo>
  )
}
