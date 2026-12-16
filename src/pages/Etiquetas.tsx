import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Aviso,
  Button,
  Card,
  CardHeader,
  DataTable,
  Input,
  PageHeader,
  Select,
  type Coluna,
} from '../components/ui'
import { useCategorias, useFerramentas } from '../features/ferramentas/api'
import {
  FILTRO_FERRAMENTAS_INICIAL,
  filtrarFerramentas,
  type FiltroFerramentas,
} from '../features/ferramentas/filtro'
import type { Ferramenta } from '../features/ferramentas/modelo'
import {
  dadosEtiqueta,
  descarregarBlob,
  etiquetasPorPagina,
  FORMATOS,
  gerarEtiquetasPdf,
  type FormatoEtiqueta,
} from '../features/etiquetas/pdf'
import { codigoEtiqueta, origemApp } from '../features/leitura/codigos'

export function Etiquetas() {
  const [params] = useSearchParams()
  const { data: ferramentas = [], isPending, error } = useFerramentas()
  const { data: categorias = [] } = useCategorias()
  const [filtro, setFiltro] = useState<FiltroFerramentas>(FILTRO_FERRAMENTAS_INICIAL)
  const [selecionadas, setSelecionadas] = useState<Set<string>>(() => {
    const inicial = params.get('ferramenta')
    return new Set(inicial ? [inicial] : [])
  })
  const [formato, setFormato] = useState<FormatoEtiqueta>('a4')
  const [aGerar, setAGerar] = useState(false)
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null)

  const visiveis = useMemo(() => filtrarFerramentas(ferramentas, filtro), [ferramentas, filtro])
  const todasVisiveisSelecionadas = visiveis.length > 0 && visiveis.every((f) => selecionadas.has(f.id))
  const origem = origemApp()
  const emDesenvolvimento = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(origem)

  function alternar(id: string) {
    setSelecionadas((atual) => {
      const novo = new Set(atual)
      if (!novo.delete(id)) novo.add(id)
      return novo
    })
  }

  function alternarVisiveis() {
    setSelecionadas((atual) => {
      const novo = new Set(atual)
      for (const f of visiveis) {
        if (todasVisiveisSelecionadas) novo.delete(f.id)
        else novo.add(f.id)
      }
      return novo
    })
  }

  async function gerar() {
    const itens = ferramentas.filter((f) => selecionadas.has(f.id)).map((f) => dadosEtiqueta(f, origem))
    if (itens.length === 0) return
    setAGerar(true)
    setMensagem(null)
    try {
      const pdf = await gerarEtiquetasPdf(itens, formato)
      descarregarBlob(pdf, 'etiquetas-ferramentas.pdf')
      setMensagem({ tipo: 'sucesso', texto: `PDF com ${itens.length} etiquetas gerado.` })
    } catch {
      setMensagem({ tipo: 'erro', texto: 'Não foi possível gerar o PDF. Tente novamente.' })
    } finally {
      setAGerar(false)
    }
  }

  const colunas: Coluna<Ferramenta>[] = [
    {
      chave: 'sel',
      titulo: 'Escolher',
      className: 'w-20',
      render: (f) => (
        <input
          type="checkbox"
          checked={selecionadas.has(f.id)}
          onChange={() => alternar(f.id)}
          aria-label={`Escolher ${f.nome}`}
          className="h-5 w-5 accent-marinho"
        />
      ),
    },
    { chave: 'codigo', titulo: 'Código', render: (f) => <span className="font-mono text-xs">{f.codigo_interno}</span> },
    { chave: 'nome', titulo: 'Ferramenta', ocultarEmCartao: true, render: (f) => f.nome },
    { chave: 'categoria', titulo: 'Categoria', render: (f) => f.categoria?.nome ?? '' },
    {
      chave: 'etiqueta',
      titulo: 'Código na etiqueta',
      render: (f) => <span className="font-mono text-xs">{codigoEtiqueta(f)}</span>,
    },
  ]

  const n = selecionadas.size
  const folhas = Math.ceil(n / etiquetasPorPagina(formato))

  return (
    <>
      <PageHeader
        titulo="Etiquetas"
        descricao="Imprima etiquetas com código QR. Ao ler uma etiqueta com a câmara, a aplicação abre a ferramenta para levantar ou devolver."
      />

      {emDesenvolvimento && (
        <Aviso tipo="info" className="mb-4">
          Está a usar o endereço local ({origem}). As etiquetas geradas aqui só funcionam neste computador. Gere-as a
          partir do endereço publicado, ou defina VITE_APP_URL.
        </Aviso>
      )}
      {mensagem && (
        <Aviso tipo={mensagem.tipo} aoFechar={() => setMensagem(null)} className="mb-4">
          {mensagem.texto}
        </Aviso>
      )}

      <Card>
        <CardHeader
          titulo="Ferramentas"
          descricao={`${n} ${n === 1 ? 'escolhida' : 'escolhidas'}${n > 0 ? `, ${folhas} ${formato === 'a4' ? (folhas === 1 ? 'folha' : 'folhas') : folhas === 1 ? 'página' : 'páginas'}` : ''}`}
          acoes={
            <>
              <Button variante="secundario" onClick={alternarVisiveis} disabled={visiveis.length === 0}>
                {todasVisiveisSelecionadas ? 'Retirar visíveis' : 'Escolher visíveis'}
              </Button>
              <Button variante="destaque" onClick={() => void gerar()} disabled={n === 0} aCarregar={aGerar}>
                Gerar PDF
              </Button>
            </>
          }
        />
        <div className="grid gap-3 border-b border-linha px-4 py-4 sm:grid-cols-3 sm:px-5">
          <Input
            rotulo="Pesquisar"
            type="search"
            value={filtro.pesquisa}
            onChange={(e) => setFiltro({ ...filtro, pesquisa: e.target.value })}
            placeholder="Nome, código ou local"
          />
          <Select
            rotulo="Categoria"
            value={filtro.categoriaId}
            onChange={(e) => setFiltro({ ...filtro, categoriaId: e.target.value })}
          >
            <option value="todas">Todas</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </Select>
          <Select rotulo="Formato" value={formato} onChange={(e) => setFormato(e.target.value as FormatoEtiqueta)}>
            {(Object.keys(FORMATOS) as FormatoEtiqueta[]).map((k) => (
              <option key={k} value={k}>
                {FORMATOS[k].rotulo}
              </option>
            ))}
          </Select>
        </div>
        {error ? (
          <div className="p-4">
            <Aviso tipo="erro">{error.message}</Aviso>
          </div>
        ) : (
          <DataTable
            colunas={colunas}
            linhas={visiveis}
            chaveLinha={(f) => f.id}
            tituloCartao={(f) => f.nome}
            aCarregar={isPending}
            vazio="Nenhuma ferramenta corresponde aos filtros."
          />
        )}
      </Card>
    </>
  )
}
