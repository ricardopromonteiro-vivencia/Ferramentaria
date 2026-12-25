import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Aviso,
  Button,
  Card,
  CardBody,
  classesBotao,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '../../components/ui'
import {
  useAtualizarFerramenta,
  useCategorias,
  useCriarFerramenta,
  useDefinirDono,
  useFerramenta,
} from '../../features/ferramentas/api'
import { useUtilizadores } from '../../features/utilizadores/api'
import {
  erroUnicidade,
  paraBaseDados,
  validarFerramenta,
  valoresDe,
  VALORES_VAZIOS,
  type ErrosFerramenta,
  type ValoresFerramenta,
} from '../../features/ferramentas/formulario'
import { ROTULOS_CONSERVACAO, ROTULOS_IDENTIFICACAO } from '../../features/ferramentas/modelo'
import type { EstadoConservacao, TipoIdentificacao } from '../../lib/database.types'
import { ErroApp } from '../../lib/erros'
import type { Categoria, Perfil } from '../../lib/database.types'

type FormularioProps = {
  inicial: ValoresFerramenta
  categorias: Categoria[]
  /** Contas que podem ser donas de uma ferramenta pessoal. */
  utilizadores: Perfil[]
  /** Na edição, o dono não muda enquanto a ferramenta está em uso: explica porquê. */
  donoBloqueado?: string
  aGuardar: boolean
  textoGuardar: string
  urlCancelar: string
  /** Na edição, o estado de conservação altera-se na ficha, para ficar no histórico. */
  conservacaoBloqueada?: boolean
  aoGuardar: (v: ValoresFerramenta) => Promise<void>
}

function Formulario({
  inicial,
  categorias,
  utilizadores,
  donoBloqueado,
  aGuardar,
  textoGuardar,
  urlCancelar,
  conservacaoBloqueada = false,
  aoGuardar,
}: FormularioProps) {
  const [v, setV] = useState<ValoresFerramenta>(inicial)
  const [erros, setErros] = useState<ErrosFerramenta>({})
  const [erroGeral, setErroGeral] = useState<string>()

  const campo = <K extends keyof ValoresFerramenta>(chave: K, valor: ValoresFerramenta[K]) =>
    setV((atual) => ({ ...atual, [chave]: valor }))

  async function submeter(e: FormEvent) {
    e.preventDefault()
    const novos = validarFerramenta(v)
    setErros(novos)
    setErroGeral(undefined)
    if (Object.keys(novos).length > 0) return
    try {
      await aoGuardar(v)
    } catch (err) {
      const unicidade = err instanceof ErroApp && err.original ? erroUnicidade(err.original) : null
      if (unicidade) setErros(unicidade)
      else setErroGeral((err as Error).message)
    }
  }

  return (
    <form onSubmit={submeter} noValidate>
      <Card>
        <CardBody className="flex flex-col gap-6">
          {erroGeral && <Aviso tipo="erro">{erroGeral}</Aviso>}

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="rotulo mb-3 text-sm text-marinho">Identificação</legend>
            <div className="sm:col-span-2">
              <Input rotulo="Nome" obrigatorio value={v.nome} onChange={(e) => campo('nome', e.target.value)} erro={erros.nome} />
            </div>
            <Select
              rotulo="Categoria"
              obrigatorio
              value={v.categoria_id}
              onChange={(e) => campo('categoria_id', e.target.value)}
              erro={erros.categoria_id}
              ajuda={
                categorias.length === 0 ? (
                  <>
                    Não há categorias.{' '}
                    <Link to="/ferramentas/categorias" className="text-destaque underline">
                      Criar categorias
                    </Link>
                  </>
                ) : undefined
              }
            >
              <option value="">Escolher...</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
            <Input
              rotulo="Código interno"
              obrigatorio
              value={v.codigo_interno}
              onChange={(e) => campo('codigo_interno', e.target.value)}
              erro={erros.codigo_interno}
              ajuda="Único. Por exemplo, FER-0001."
            />
            <Select
              rotulo="Tipo de identificação"
              value={v.tipo_identificacao}
              onChange={(e) => campo('tipo_identificacao', e.target.value as TipoIdentificacao | '')}
            >
              <option value="">Sem identificação</option>
              {(Object.keys(ROTULOS_IDENTIFICACAO) as TipoIdentificacao[]).map((t) => (
                <option key={t} value={t}>
                  {ROTULOS_IDENTIFICACAO[t]}
                </option>
              ))}
            </Select>
            <Input
              rotulo="ID de rastreamento"
              value={v.id_rastreamento}
              onChange={(e) => campo('id_rastreamento', e.target.value)}
              erro={erros.id_rastreamento}
              ajuda="Valor do código QR, código de barras ou tag NFC. Único."
            />
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="rotulo mb-3 text-sm text-marinho">Local e características</legend>
            <div className="sm:col-span-2">
              <Select
                rotulo="Pertence a"
                value={v.dono_id}
                onChange={(e) => campo('dono_id', e.target.value)}
                disabled={Boolean(donoBloqueado)}
                ajuda={
                  donoBloqueado
                    ? donoBloqueado
                    : 'Ferramenta pessoal: fica sempre com essa pessoa, só ela e a gestão a veem, e não pode ser levantada nem reservada. Mantém manutenções, calibrações e licenças.'
                }
              >
                <option value="">Ferramentaria (de todos)</option>
                {utilizadores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </Select>
            </div>
            {!v.dono_id && (
            <Input
              rotulo="Local físico na ferramentaria"
              obrigatorio
              value={v.local_fisico}
              onChange={(e) => campo('local_fisico', e.target.value)}
              erro={erros.local_fisico}
              ajuda="Por exemplo, Armário A3, prateleira 2."
            />
            )}
            <Input
              rotulo="Peso (kg)"
              inputMode="decimal"
              value={v.peso}
              onChange={(e) => campo('peso', e.target.value)}
              erro={erros.peso}
              ajuda="Opcional."
            />
            <Select
              rotulo="Estado de conservação"
              value={v.estado_conservacao}
              onChange={(e) => campo('estado_conservacao', e.target.value as EstadoConservacao)}
              disabled={conservacaoBloqueada}
              ajuda={conservacaoBloqueada ? 'Para alterar, use Registar conservação na ficha: fica no histórico.' : undefined}
            >
              {(Object.keys(ROTULOS_CONSERVACAO) as EstadoConservacao[]).map((c) => (
                <option key={c} value={c}>
                  {ROTULOS_CONSERVACAO[c]}
                </option>
              ))}
            </Select>
            <div className="sm:col-span-2">
              <Textarea
                rotulo="Observações e notas"
                value={v.observacoes}
                onChange={(e) => campo('observacoes', e.target.value)}
                erro={erros.observacoes}
              />
            </div>
          </fieldset>

          <div className="flex flex-col-reverse gap-2 border-t border-linha pt-4 sm:flex-row sm:justify-end">
            <Link to={urlCancelar} className={classesBotao('secundario')}>
              Cancelar
            </Link>
            <Button type="submit" aCarregar={aGuardar}>
              {textoGuardar}
            </Button>
          </div>
        </CardBody>
      </Card>
    </form>
  )
}

export function NovaFerramenta() {
  const navegar = useNavigate()
  const { data: categorias = [], isPending } = useCategorias()
  const criar = useCriarFerramenta()
  const { data: perfis = [] } = useUtilizadores()
  // Vindo da leitura de um código desconhecido: preenche o ID de rastreamento
  const [params] = useSearchParams()
  const codigoLido = params.get('codigo')?.trim() ?? ''

  if (isPending) return <p className="text-sm text-texto-suave">A carregar...</p>

  return (
    <>
      <PageHeader titulo="Nova ferramenta" descricao="Os campos marcados como obrigatórios têm de ser preenchidos." />
      <Formulario
        inicial={{ ...VALORES_VAZIOS, id_rastreamento: codigoLido }}
        categorias={categorias}
        utilizadores={perfis.filter((p) => p.ativo)}
        aGuardar={criar.isPending}
        textoGuardar="Criar ferramenta"
        urlCancelar="/ferramentas"
        aoGuardar={async (v) => {
          const id = await criar.mutateAsync(paraBaseDados(v))
          navegar(`/ferramentas/${id}`, { replace: true })
        }}
      />
    </>
  )
}

export function EditarFerramenta() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { data: f, isPending, error } = useFerramenta(id)
  const { data: categorias = [], isPending: aCarregarCategorias } = useCategorias()
  const atualizar = useAtualizarFerramenta()
  const definirDono = useDefinirDono()
  const { data: perfis = [] } = useUtilizadores()

  if (isPending || aCarregarCategorias) return <p className="text-sm text-texto-suave">A carregar...</p>
  if (error) return <Aviso tipo="erro">{error.message}</Aviso>
  if (!f) return <Aviso tipo="erro">A ferramenta não existe ou foi removida.</Aviso>

  return (
    <>
      <PageHeader titulo="Editar ferramenta" descricao={`${f.nome} (${f.codigo_interno})`} />
      <Formulario
        inicial={valoresDe(f)}
        categorias={categorias}
        utilizadores={perfis.filter((p) => p.ativo || p.id === f.dono_id)}
        donoBloqueado={f.disponibilidade === 'em_uso' ? 'A ferramenta está em uso. Registe primeiro a devolução.' : undefined}
        aGuardar={atualizar.isPending || definirDono.isPending}
        textoGuardar="Guardar alterações"
        urlCancelar={`/ferramentas/${f.id}`}
        conservacaoBloqueada
        aoGuardar={async (v) => {
          // O dono muda primeiro: se a base de dados recusar, nada mais é guardado
          if ((v.dono_id || null) !== f.dono_id) await definirDono.mutateAsync({ id: f.id, donoId: v.dono_id || null })
          await atualizar.mutateAsync({ id: f.id, dados: paraBaseDados(v) })
          navegar(`/ferramentas/${f.id}`, { replace: true })
        }}
      />
    </>
  )
}
