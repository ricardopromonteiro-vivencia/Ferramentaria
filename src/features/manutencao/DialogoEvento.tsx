import { useRef, useState, type ChangeEvent } from 'react'
import { Aviso, Button, Dialogo, Input, Select, Textarea } from '../../components/ui'
import type { Anexo, TipoAnexo, TipoEventoManutencao } from '../../lib/database.types'
import { useCarregarDocumento, useCarregarLink } from '../anexos/api'
import { ACEITAR_DOCUMENTOS, formatarTamanho, ROTULOS_TIPO_ANEXO, validarDocumento, validarLink } from '../anexos/ficheiros'
import { useRegistarEvento } from './api'
import { ALERTA_DO_EVENTO, paraInputData, ROTULOS_TIPO_ALERTA, ROTULOS_TIPO_EVENTO } from './modelo'

const TIPOS: TipoEventoManutencao[] = ['inspecao', 'licenca', 'reparacao', 'renovacao', 'calibracao']

type Origem = 'nenhum' | 'existente' | 'novo' | 'link'

/** Tipo do documento criado a partir do registo: certificado, exceto nas reparações. */
const tipoAnexoDe = (tipo: TipoEventoManutencao): Exclude<TipoAnexo, 'foto'> =>
  tipo === 'reparacao' ? 'outro' : 'certificado'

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
  const carregarDocumento = useCarregarDocumento(ferramenta.id)
  const carregarLink = useCarregarLink(ferramenta.id)
  const [tipo, setTipo] = useState<TipoEventoManutencao>('inspecao')
  const [data, setData] = useState(() => paraInputData(new Date()))
  const [validade, setValidade] = useState('')
  const [responsavel, setResponsavel] = useState('')
  const [notas, setNotas] = useState('')
  const [anexoId, setAnexoId] = useState('')
  const [origem, setOrigem] = useState<Origem>('nenhum')
  const [ficheiro, setFicheiro] = useState<File | null>(null)
  const [link, setLink] = useState('')
  const [erroDocumento, setErroDocumento] = useState<string>()
  const [aEnviar, setAEnviar] = useState(false)
  /** Documento já criado numa tentativa anterior que falhou ao registar: evita duplicados. */
  const [anexoCriado, setAnexoCriado] = useState<string | null>(null)
  const refDocumento = useRef<HTMLInputElement>(null)
  const refGaleria = useRef<HTMLInputElement>(null)
  const refCamara = useRef<HTMLInputElement>(null)
  const [atualizarAlerta, setAtualizarAlerta] = useState(true)
  const [erros, setErros] = useState<{ data?: string; validade?: string }>({})
  const [erroGeral, setErroGeral] = useState<string>()

  const alerta = ROTULOS_TIPO_ALERTA[ALERTA_DO_EVENTO[tipo]].toLowerCase()

  function escolherFicheiro(e: ChangeEvent<HTMLInputElement>) {
    const escolhido = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!escolhido) return
    setFicheiro(escolhido)
    setAnexoCriado(null)
    setErroDocumento(validarDocumento(escolhido))
  }

  function mudarOrigem(nova: Origem) {
    setOrigem(nova)
    setErroDocumento(undefined)
  }

  /** Devolve o id do documento a associar (enviando o ficheiro ou o link novo se for preciso). undefined = dados inválidos. */
  async function resolverDocumento(): Promise<string | null | undefined> {
    if (origem === 'nenhum') return null
    if (origem === 'existente') return anexoId || null
    if (anexoCriado) return anexoCriado
    const descricao = `Registo de ${ROTULOS_TIPO_EVENTO[tipo].toLowerCase()}`
    if (origem === 'novo') {
      if (!ficheiro) {
        setErroDocumento('Escolha um ficheiro ou tire uma foto.')
        return undefined
      }
      const invalido = validarDocumento(ficheiro)
      if (invalido) {
        setErroDocumento(invalido)
        return undefined
      }
      const r = await carregarDocumento.mutateAsync({ ficheiro, tipo: tipoAnexoDe(tipo), descricao })
      setAnexoCriado(r.id ?? null)
      return r.id ?? null
    }
    const valido = validarLink(link)
    if (!valido.ok) {
      setErroDocumento(valido.erro)
      return undefined
    }
    const r = await carregarLink.mutateAsync({ endereco: valido.url, tipo: tipoAnexoDe(tipo), descricao })
    setAnexoCriado(r.id)
    return r.id
  }

  async function confirmar() {
    setErroGeral(undefined)
    const novos = {
      data: data ? undefined : 'Indique a data.',
      validade: validade && data && validade < data ? 'A validade não pode ser anterior à data.' : undefined,
    }
    setErros(novos)
    if (novos.data || novos.validade) return
    setErroDocumento(undefined)
    let idDocumento: string | null | undefined
    setAEnviar(true)
    try {
      idDocumento = await resolverDocumento()
    } catch (e) {
      setErroGeral((e as Error).message)
      return
    } finally {
      setAEnviar(false)
    }
    if (idDocumento === undefined) return
    registar.mutate(
      {
        ferramentaId: ferramenta.id,
        tipo,
        data,
        validade: validade || null,
        responsavel,
        notas,
        anexoId: idDocumento,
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
      aProcessar={registar.isPending || aEnviar}
      aoConfirmar={() => void confirmar()}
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
          value={origem}
          onChange={(e) => mudarOrigem(e.target.value as Origem)}
          ajuda="Opcional. Associe um certificado ou outro documento a este registo."
        >
          <option value="nenhum">Nenhum</option>
          <option value="existente" disabled={documentos.length === 0}>
            Já carregado{documentos.length === 0 ? ' (sem documentos)' : ''}
          </option>
          <option value="novo">Carregar ficheiro ou foto</option>
          <option value="link">Link</option>
        </Select>
        {origem === 'existente' && (
          <Select rotulo="Documento já carregado" value={anexoId} onChange={(e) => setAnexoId(e.target.value)}>
            <option value="">Nenhum</option>
            {documentos.map((d) => (
              <option key={d.id} value={d.id}>
                {ROTULOS_TIPO_ANEXO[d.tipo]}: {d.nome}
              </option>
            ))}
          </Select>
        )}
        {origem === 'novo' && (
          <div className="flex flex-col gap-2">
            <input
              ref={refDocumento}
              type="file"
              accept={ACEITAR_DOCUMENTOS}
              className="sr-only"
              aria-label="Escolher documento"
              onChange={escolherFicheiro}
            />
            <input
              ref={refGaleria}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Escolher da galeria"
              onChange={escolherFicheiro}
            />
            <input
              ref={refCamara}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label="Tirar fotografia"
              onChange={escolherFicheiro}
            />
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" tamanho="sm" onClick={() => refDocumento.current?.click()}>
                Documento
              </Button>
              <Button variante="secundario" tamanho="sm" onClick={() => refGaleria.current?.click()}>
                Galeria
              </Button>
              <Button variante="secundario" tamanho="sm" onClick={() => refCamara.current?.click()}>
                Câmara
              </Button>
            </div>
            {ficheiro ? (
              <p className="text-sm break-all">
                {ficheiro.name} <span className="text-texto-suave">({formatarTamanho(ficheiro.size)})</span>
              </p>
            ) : (
              <p className="text-xs text-texto-suave">PDF, Word, Excel, texto ou imagem. Máximo 20 MB.</p>
            )}
            {erroDocumento && (
              <p role="alert" className="text-xs text-indisponivel">
                {erroDocumento}
              </p>
            )}
          </div>
        )}
        {origem === 'link' && (
          <Input
            rotulo="Link do documento"
            type="url"
            inputMode="url"
            value={link}
            onChange={(e) => {
              setLink(e.target.value)
              setAnexoCriado(null)
            }}
            erro={erroDocumento}
            maxLength={2000}
            ajuda="Endereço completo, começado por https://."
          />
        )}
        <Textarea rotulo="Notas" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={2000} className="min-h-20" />
      </div>
    </Dialogo>
  )
}
