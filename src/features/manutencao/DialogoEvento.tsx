import { useState } from 'react'
import { Aviso, Dialogo, Input, Select, Textarea } from '../../components/ui'
import type { Anexo, TipoEventoManutencao } from '../../lib/database.types'
import { ROTULOS_TIPO_ANEXO } from '../anexos/ficheiros'
import { useRegistarEvento } from './api'
import { ALERTA_DO_EVENTO, paraInputData, ROTULOS_TIPO_ALERTA, ROTULOS_TIPO_EVENTO } from './modelo'

const TIPOS: TipoEventoManutencao[] = ['inspecao', 'licenca', 'reparacao', 'renovacao', 'calibracao']

type DialogoEventoProps = {
  ferramenta: { id: string; nome: string }
  /** Documentos da ferramenta que se podem associar ao registo. */
  documentos: Anexo[]
  aoFechar: () => void
  aoConcluir: (mensagem: string) => void
}

/** Registar uma manutenção, inspeção ou licença. Montar apenas quando aberto. */
export function DialogoEvento({ ferramenta, documentos, aoFechar, aoConcluir }: DialogoEventoProps) {
  const registar = useRegistarEvento()
  const [tipo, setTipo] = useState<TipoEventoManutencao>('inspecao')
  const [data, setData] = useState(() => paraInputData(new Date()))
  const [validade, setValidade] = useState('')
  const [responsavel, setResponsavel] = useState('')
  const [notas, setNotas] = useState('')
  const [anexoId, setAnexoId] = useState('')
  const [atualizarAlerta, setAtualizarAlerta] = useState(true)
  const [erros, setErros] = useState<{ data?: string; validade?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()

  const alerta = ROTULOS_TIPO_ALERTA[ALERTA_DO_EVENTO[tipo]].toLowerCase()

  function confirmar() {
    setErroGeral(undefined)
    const novos = {
      data: data ? undefined : 'Indique a data.',
      validade: validade && data && validade < data ? 'A validade não pode ser anterior à data.' : undefined,
    }
    setErros(novos)
    if (novos.data || novos.validade) return
    registar.mutate(
      {
        ferramentaId: ferramenta.id,
        tipo,
        data,
        validade: validade || null,
        responsavel,
        notas,
        anexoId: anexoId || null,
        atualizarAlerta: Boolean(validade) && atualizarAlerta,
      },
      {
        onSuccess: () => aoConcluir(`${ROTULOS_TIPO_EVENTO[tipo]} registada.`),
        onError: (e) => setErroGeral(e.message),
      },
    )
  }

  return (
    <Dialogo
      aberto
      titulo="Registar manutenção"
      textoConfirmar="Registar"
      aProcessar={registar.isPending}
      aoConfirmar={confirmar}
      aoCancelar={aoFechar}
    >
      <p className="mb-4 font-semibold text-marinho">{ferramenta.nome}</p>
      <div className="flex flex-col gap-4">
        {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}
        <Select rotulo="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoEventoManutencao)}>
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {ROTULOS_TIPO_EVENTO[t]}
            </option>
          ))}
        </Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            rotulo="Data"
            obrigatorio
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            erro={erros.data}
          />
          <Input
            rotulo="Válido até"
            type="date"
            value={validade}
            onChange={(e) => setValidade(e.target.value)}
            erro={erros.validade}
            ajuda="Opcional. Para inspeções e licenças."
          />
        </div>
        {validade && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={atualizarAlerta}
              onChange={(e) => setAtualizarAlerta(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-marinho"
            />
            Atualizar o alerta de {alerta} para esta validade
          </label>
        )}
        <Input
          rotulo="Responsável ou entidade"
          value={responsavel}
          onChange={(e) => setResponsavel(e.target.value)}
          maxLength={150}
          ajuda="Quem fez ou emitiu. Por exemplo, a oficina ou a entidade inspetora."
        />
        <Select
          rotulo="Documento"
          value={anexoId}
          onChange={(e) => setAnexoId(e.target.value)}
          ajuda={
            documentos.length === 0
              ? 'Sem documentos. Carregue primeiro o certificado em Fotos e anexos.'
              : 'Opcional. Escolha um documento já carregado.'
          }
        >
          <option value="">Nenhum</option>
          {documentos.map((d) => (
            <option key={d.id} value={d.id}>
              {ROTULOS_TIPO_ANEXO[d.tipo]}: {d.nome}
            </option>
          ))}
        </Select>
        <Textarea rotulo="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={2000} className="min-h-20" />
      </div>
    </Dialogo>
  )
}
