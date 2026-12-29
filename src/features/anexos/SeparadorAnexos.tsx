import { useCallback, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  Aviso,
  Button,
  Card,
  CardBody,
  CardHeader,
  Dialogo,
  Input,
  Select,
  VisorImagem,
} from '../../components/ui'
import { formatarData } from '../../lib/datas'
import type { Anexo, TipoAnexo } from '../../lib/database.types'
import {
  useAnexos,
  useCarregarDocumento,
  useCarregarFoto,
  useCarregarLink,
  useDefinirFotoPrincipal,
  useRemoverAnexo,
  useUrlsAssinadas,
} from './api'
import {
  ACEITAR_DOCUMENTOS,
  formatarTamanho,
  ROTULOS_TIPO_ANEXO,
  validarDocumento,
  validarFoto,
  validarLink,
} from './ficheiros'

type Mensagem = { tipo: 'sucesso' | 'erro' | 'info'; texto: string }

type SeparadorAnexosProps = {
  ferramentaId: string
  nomeFerramenta: string
  fotoPrincipal: string | null
  podeGerir: boolean
}

const TIPOS_DOCUMENTO: Exclude<TipoAnexo, 'foto'>[] = ['certificado', 'manual', 'outro']

export function SeparadorAnexos({ ferramentaId, nomeFerramenta, fotoPrincipal, podeGerir }: SeparadorAnexosProps) {
  const { data: anexos = [], isPending, error } = useAnexos(ferramentaId)
  const fotos = anexos.filter((a) => a.tipo === 'foto')
  const documentos = anexos.filter((a) => a.tipo !== 'foto')

  const { data: urlsFotos = {} } = useUrlsAssinadas(
    'fotos',
    fotos.flatMap((f) => [f.caminho, f.caminho_miniatura ?? '']),
  )
  const { data: urlsDocs = {} } = useUrlsAssinadas('anexos', documentos.map((d) => d.caminho))

  const carregarFoto = useCarregarFoto(ferramentaId)
  const carregarDocumento = useCarregarDocumento(ferramentaId)
  const carregarLink = useCarregarLink(ferramentaId)
  const remover = useRemoverAnexo(ferramentaId)
  const definirPrincipal = useDefinirFotoPrincipal(ferramentaId)

  const [mensagem, setMensagem] = useState<Mensagem | null>(null)
  const [progresso, setProgresso] = useState<string | null>(null)
  const [aRemover, setARemover] = useState<Anexo | null>(null)
  const [emVisor, setEmVisor] = useState<Anexo | null>(null)
  const [tipoDoc, setTipoDoc] = useState<Exclude<TipoAnexo, 'foto'>>('certificado')
  const [descricaoDoc, setDescricaoDoc] = useState('')
  const [ficheiroDoc, setFicheiroDoc] = useState<File | null>(null)
  const [erroDoc, setErroDoc] = useState<string>()
  const [origemDoc, setOrigemDoc] = useState<'ficheiro' | 'link'>('ficheiro')
  const [linkDoc, setLinkDoc] = useState('')
  const [dialogoLinkFoto, setDialogoLinkFoto] = useState(false)
  const [linkFoto, setLinkFoto] = useState('')
  const [erroLinkFoto, setErroLinkFoto] = useState<string>()
  const refInputFotos = useRef<HTMLInputElement>(null)
  const refInputDoc = useRef<HTMLInputElement>(null)

  async function aoEscolherFotos(e: ChangeEvent<HTMLInputElement>) {
    const ficheiros = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (ficheiros.length === 0) return
    setMensagem(null)

    const erros: string[] = []
    let original = 0
    let final = 0
    let ok = 0
    for (const [i, f] of ficheiros.entries()) {
      const invalido = validarFoto(f)
      if (invalido) {
        erros.push(invalido)
        continue
      }
      setProgresso(`A otimizar e carregar ${i + 1} de ${ficheiros.length}...`)
      try {
        const r = await carregarFoto.mutateAsync(f)
        original += r.tamanhoOriginal
        final += r.tamanhoFinal
        ok++
      } catch (err) {
        erros.push(`"${f.name}": ${(err as Error).message}`)
      }
    }
    setProgresso(null)

    if (ok > 0 && erros.length === 0) {
      setMensagem({
        tipo: 'sucesso',
        texto: `${ok === 1 ? '1 fotografia carregada' : `${ok} fotografias carregadas`}. Tamanho reduzido de ${formatarTamanho(original)} para ${formatarTamanho(final)}.`,
      })
    } else if (erros.length > 0) {
      setMensagem({
        tipo: 'erro',
        texto: `${ok > 0 ? `${ok} carregadas. ` : ''}Não foi possível carregar: ${erros.join(' ')}`,
      })
    }
  }

  // Estável: o diálogo devolve o foco ao botão Cancelar sempre que esta função muda
  const fecharDialogoLinkFoto = useCallback(() => {
    setDialogoLinkFoto(false)
    setErroLinkFoto(undefined)
  }, [])

  async function aoGuardarLinkFoto() {
    const valido = validarLink(linkFoto)
    if (!valido.ok) {
      setErroLinkFoto(valido.erro)
      return
    }
    setErroLinkFoto(undefined)
    try {
      await carregarLink.mutateAsync({ endereco: valido.url, tipo: 'foto' })
      setMensagem({ tipo: 'sucesso', texto: 'Fotografia adicionada por link.' })
      setDialogoLinkFoto(false)
      setLinkFoto('')
    } catch (err) {
      setErroLinkFoto((err as Error).message)
    }
  }

  async function aoCarregarDocumento(e: FormEvent) {
    e.preventDefault()
    if (origemDoc === 'link') {
      const valido = validarLink(linkDoc)
      if (!valido.ok) {
        setErroDoc(valido.erro)
        return
      }
      setErroDoc(undefined)
      setMensagem(null)
      try {
        await carregarLink.mutateAsync({ endereco: valido.url, tipo: tipoDoc, descricao: descricaoDoc })
        setMensagem({ tipo: 'sucesso', texto: 'Documento adicionado por link.' })
        setLinkDoc('')
        setDescricaoDoc('')
      } catch (err) {
        setMensagem({ tipo: 'erro', texto: (err as Error).message })
      }
      return
    }
    if (!ficheiroDoc) {
      setErroDoc('Escolha um ficheiro.')
      return
    }
    const invalido = validarDocumento(ficheiroDoc)
    if (invalido) {
      setErroDoc(invalido)
      return
    }
    setErroDoc(undefined)
    setMensagem(null)
    setProgresso('A carregar o documento...')
    try {
      const r = await carregarDocumento.mutateAsync({ ficheiro: ficheiroDoc, tipo: tipoDoc, descricao: descricaoDoc })
      setMensagem({
        tipo: 'sucesso',
        texto:
          r.tamanhoFinal < r.tamanhoOriginal
            ? `Documento carregado. Imagem reduzida de ${formatarTamanho(r.tamanhoOriginal)} para ${formatarTamanho(r.tamanhoFinal)}.`
            : 'Documento carregado.',
      })
      setFicheiroDoc(null)
      setDescricaoDoc('')
      if (refInputDoc.current) refInputDoc.current.value = ''
    } catch (err) {
      setMensagem({ tipo: 'erro', texto: (err as Error).message })
    } finally {
      setProgresso(null)
    }
  }

  function confirmarRemover() {
    if (!aRemover) return
    remover.mutate(aRemover, {
      onSuccess: () => setMensagem({ tipo: 'sucesso', texto: `"${aRemover.nome}" removido.` }),
      onError: (err) => setMensagem({ tipo: 'erro', texto: err.message }),
      onSettled: () => setARemover(null),
    })
  }

  function tornarPrincipal(foto: Anexo) {
    definirPrincipal.mutate(foto.id, {
      onSuccess: () => setMensagem({ tipo: 'sucesso', texto: 'Foto principal alterada.' }),
      onError: (err) => setMensagem({ tipo: 'erro', texto: err.message }),
    })
  }

  const ocupado = progresso !== null

  if (error) return <Aviso tipo="erro">{error.message}</Aviso>

  return (
    <div className="flex flex-col gap-6">
      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)}>
          {mensagem.texto}
        </Aviso>
      )}
      {progresso && <Aviso tipo="info">{progresso}</Aviso>}

      <Card>
        <CardHeader
          titulo="Fotografias"
          descricao={
            podeGerir
              ? 'As fotografias são reduzidas automaticamente antes de carregar, mantendo a nitidez.'
              : `${fotos.length} fotografias`
          }
          acoes={
            podeGerir && (
              <>
                <input
                  ref={refInputFotos}
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  aria-label="Escolher fotografias"
                  onChange={aoEscolherFotos}
                  disabled={ocupado}
                />
                <Button variante="secundario" onClick={() => setDialogoLinkFoto(true)} disabled={ocupado}>
                  Adicionar por link
                </Button>
                <Button variante="destaque" onClick={() => refInputFotos.current?.click()} disabled={ocupado}>
                  Adicionar fotografias
                </Button>
              </>
            )
          }
        />
        <CardBody>
          {isPending ? (
            <p className="text-sm text-texto-suave">A carregar...</p>
          ) : fotos.length === 0 ? (
            <p className="text-sm text-texto-suave">Ainda não há fotografias.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {fotos.map((f) => {
                const url = urlsFotos[f.caminho_miniatura ?? ''] ?? urlsFotos[f.caminho]
                const principal = f.caminho === fotoPrincipal
                return (
                  <li key={f.id} className="flex flex-col overflow-hidden rounded-base border border-linha bg-superficie">
                    <button
                      type="button"
                      onClick={() => setEmVisor(f)}
                      className="relative block aspect-[4/3] bg-fundo"
                      aria-label={`Ver ${f.nome}`}
                    >
                      {url && <img src={url} alt={f.nome} className="h-full w-full object-cover" loading="lazy" />}
                      {principal && (
                        <span className="rotulo absolute top-1.5 left-1.5 rounded-base bg-marinho px-1.5 py-0.5 text-[10px] text-white">
                          Principal
                        </span>
                      )}
                    </button>
                    <div className="flex flex-1 flex-col gap-2 p-2">
                      <div className="text-xs text-texto-suave">
                        {f.largura && f.altura ? `${f.largura} x ${f.altura} px, ` : ''}
                        {formatarTamanho(f.tamanho_bytes)}
                      </div>
                      {podeGerir && (
                        <div className="mt-auto flex flex-wrap gap-1.5">
                          {!principal && (
                            <Button
                              tamanho="sm"
                              variante="secundario"
                              onClick={() => tornarPrincipal(f)}
                              disabled={definirPrincipal.isPending}
                            >
                              Principal
                            </Button>
                          )}
                          <Button tamanho="sm" variante="fantasma" onClick={() => setARemover(f)}>
                            Remover
                          </Button>
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader titulo="Documentos" descricao="Certificados, manuais e outros documentos." />
        {podeGerir && (
          <form onSubmit={aoCarregarDocumento} noValidate className="grid gap-3 border-b border-linha px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
            <Select rotulo="Tipo" value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value as typeof tipoDoc)}>
              {TIPOS_DOCUMENTO.map((t) => (
                <option key={t} value={t}>
                  {ROTULOS_TIPO_ANEXO[t]}
                </option>
              ))}
            </Select>
            <Input
              rotulo="Descrição"
              value={descricaoDoc}
              onChange={(e) => setDescricaoDoc(e.target.value)}
              maxLength={500}
              ajuda="Opcional. Por exemplo, certificado de calibração 2026."
            />
            <div className="flex flex-col gap-3 sm:col-span-2">
              <Select
                rotulo="Origem"
                value={origemDoc}
                onChange={(e) => {
                  setOrigemDoc(e.target.value as typeof origemDoc)
                  setErroDoc(undefined)
                }}
              >
                <option value="ficheiro">Ficheiro</option>
                <option value="link">Link</option>
              </Select>
              {origemDoc === 'ficheiro' ? (
                <Input
                  ref={refInputDoc}
                  rotulo="Ficheiro"
                  type="file"
                  accept={ACEITAR_DOCUMENTOS}
                  onChange={(e) => setFicheiroDoc(e.target.files?.[0] ?? null)}
                  erro={erroDoc}
                  ajuda="PDF, Word, Excel, texto ou imagem. Máximo 20 MB."
                  className="py-2"
                />
              ) : (
                <Input
                  rotulo="Link do documento"
                  type="url"
                  inputMode="url"
                  value={linkDoc}
                  onChange={(e) => setLinkDoc(e.target.value)}
                  erro={erroDoc}
                  maxLength={2000}
                  ajuda="Endereço completo, começado por https://. O documento fica no sítio original."
                />
              )}
            </div>
            <div className="flex items-start sm:pt-6">
              <Button type="submit" disabled={ocupado || carregarLink.isPending} larguraTotal>
                {origemDoc === 'link' ? 'Adicionar link' : 'Carregar documento'}
              </Button>
            </div>
          </form>
        )}
        {isPending ? (
          <p className="px-4 py-6 text-sm text-texto-suave">A carregar...</p>
        ) : documentos.length === 0 ? (
          <p className="px-4 py-6 text-sm text-texto-suave sm:px-5">Ainda não há documentos.</p>
        ) : (
          <ul className="divide-y divide-linha">
            {documentos.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <div className="font-semibold break-all text-marinho">{d.nome}</div>
                  <div className="text-xs text-texto-suave">
                    {ROTULOS_TIPO_ANEXO[d.tipo]}, {formatarTamanho(d.tamanho_bytes)}, {formatarData(d.criado_em)}
                  </div>
                  {d.descricao && <div className="mt-1 text-sm">{d.descricao}</div>}
                </div>
                <div className="flex gap-2">
                  {urlsDocs[d.caminho] ? (
                    <a
                      href={urlsDocs[d.caminho]}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rotulo inline-flex h-8 items-center rounded-base border border-marinho/30 px-3 text-xs text-marinho hover:border-marinho"
                    >
                      Abrir
                    </a>
                  ) : (
                    <span className="text-xs text-texto-suave">A preparar...</span>
                  )}
                  {podeGerir && (
                    <Button tamanho="sm" variante="fantasma" onClick={() => setARemover(d)}>
                      Remover
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialogo
        aberto={aRemover !== null}
        titulo={aRemover?.tipo === 'foto' ? 'Remover fotografia' : 'Remover documento'}
        textoConfirmar="Remover"
        perigo
        aProcessar={remover.isPending}
        aoConfirmar={confirmarRemover}
        aoCancelar={() => setARemover(null)}
      >
        <p>
          Remover <strong>{aRemover?.nome}</strong> de {nomeFerramenta}? Esta ação não pode ser desfeita.
        </p>
      </Dialogo>

      <Dialogo
        aberto={dialogoLinkFoto}
        titulo="Adicionar fotografia por link"
        textoConfirmar="Adicionar"
        aProcessar={carregarLink.isPending}
        aoConfirmar={() => void aoGuardarLinkFoto()}
        aoCancelar={fecharDialogoLinkFoto}
      >
        <Input
          rotulo="Link da imagem"
          type="url"
          inputMode="url"
          value={linkFoto}
          onChange={(e) => setLinkFoto(e.target.value)}
          erro={erroLinkFoto}
          maxLength={2000}
          ajuda="Endereço completo da imagem, começado por https://. A imagem fica no sítio original e não é reduzida."
        />
      </Dialogo>

      <VisorImagem
        url={emVisor ? (urlsFotos[emVisor.caminho] ?? null) : null}
        descricao={emVisor?.nome ?? ''}
        aoFechar={() => setEmVisor(null)}
      />
    </div>
  )
}
