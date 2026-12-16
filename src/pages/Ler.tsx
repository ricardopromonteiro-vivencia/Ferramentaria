import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { eGestor } from '../app/navegacao'
import { useAuth } from '../auth/contexto'
import { Aviso, Card, CardBody, classesBotao, PageHeader, Tabs } from '../components/ui'
import { useFerramentas } from '../features/ferramentas/api'
import { extrairCodigo, resolverFerramenta } from '../features/leitura/codigos'
import { LeitorCamera } from '../features/leitura/LeitorCamera'
import { LeitorNfc } from '../features/leitura/LeitorNfc'
import { PesquisaManual } from '../features/leitura/PesquisaManual'
import { ResultadoLeitura } from '../features/leitura/ResultadoLeitura'

/**
 * Identifica uma ferramenta por QR, código de barras, NFC ou pesquisa.
 * O código fica no endereço (?codigo=...): assim a leitura com a câmara do telemóvel
 * ou com uma tag NFC abre diretamente a ferramenta.
 */
export function Ler() {
  const { perfil } = useAuth()
  const gestor = eGestor(perfil?.papel)
  const [params, setParams] = useSearchParams()
  const codigo = params.get('codigo')?.trim() || null
  const { data: ferramentas = [], isPending, error } = useFerramentas()
  const [separador, setSeparador] = useState('camara')
  const [aviso, setAviso] = useState<string | null>(null)

  const ferramenta = useMemo(() => (codigo ? resolverFerramenta(ferramentas, codigo) : null), [codigo, ferramentas])

  function abrir(lido: string) {
    setAviso(null)
    setParams({ codigo: extrairCodigo(lido) })
  }

  function abrirNfc(candidatos: string[]) {
    if (candidatos.length === 0) {
      setAviso('A tag está vazia e não tem número de série legível. Use a câmara ou a pesquisa manual.')
      return
    }
    // Prefere o valor que corresponde a uma ferramenta; senão mostra o primeiro como "não encontrado"
    abrir(candidatos.find((c) => resolverFerramenta(ferramentas, c)) ?? candidatos[0])
  }

  const lerOutro = () => setParams({})

  if (codigo) {
    return (
      <>
        <PageHeader titulo="Ler código" />
        {error ? (
          <Aviso tipo="erro">{error.message}</Aviso>
        ) : isPending ? (
          <p className="text-sm text-texto-suave">A procurar a ferramenta...</p>
        ) : ferramenta && perfil ? (
          <ResultadoLeitura ferramenta={ferramenta} perfil={perfil} aoLerOutro={lerOutro} />
        ) : (
          <Card>
            <CardBody className="flex flex-col gap-4">
              <p className="text-sm">
                Não existe nenhuma ferramenta com o código <strong className="font-mono">{codigo}</strong>.
              </p>
              <div className="flex flex-wrap gap-2">
                {gestor && (
                  <Link to={`/ferramentas/nova?codigo=${encodeURIComponent(codigo)}`} className={classesBotao('destaque')}>
                    Criar ferramenta com este código
                  </Link>
                )}
                <button type="button" onClick={lerOutro} className={classesBotao('secundario')}>
                  Ler outro código
                </button>
              </div>
            </CardBody>
          </Card>
        )}
      </>
    )
  }

  return (
    <>
      <PageHeader
        titulo="Ler código"
        descricao="Identifique a ferramenta pelo código QR, código de barras ou tag NFC, para a levantar ou devolver."
      />
      {aviso && (
        <Aviso tipo="info" aoFechar={() => setAviso(null)} className="mb-4">
          {aviso}
        </Aviso>
      )}
      <Card>
        <CardBody>
          <Tabs
            ativo={separador}
            aoMudar={setSeparador}
            separadores={[
              { id: 'camara', rotulo: 'Câmara', conteudo: <LeitorCamera aoLer={abrir} /> },
              { id: 'nfc', rotulo: 'NFC', conteudo: <LeitorNfc aoLer={abrirNfc} /> },
              {
                id: 'manual',
                rotulo: 'Pesquisa manual',
                conteudo: isPending ? (
                  <p className="text-sm text-texto-suave">A carregar...</p>
                ) : (
                  <PesquisaManual ferramentas={ferramentas} aoEscolher={abrir} />
                ),
              },
            ]}
          />
        </CardBody>
      </Card>
    </>
  )
}
