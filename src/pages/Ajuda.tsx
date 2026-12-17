import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ROTULOS_PAPEL } from '../app/navegacao'
import { useAuth } from '../auth/contexto'
import { Card, CardBody, Input, PageHeader } from '../components/ui'
import { ajudaParaPapel, filtrarAjuda } from '../features/ajuda/conteudo'

export function Ajuda() {
  const { perfil } = useAuth()
  const [pesquisa, setPesquisa] = useState('')
  const disponiveis = useMemo(() => ajudaParaPapel(perfil?.papel), [perfil?.papel])
  const seccoes = useMemo(() => filtrarAjuda(disponiveis, pesquisa), [disponiveis, pesquisa])

  return (
    <>
      <PageHeader
        titulo="Ajuda"
        descricao={
          perfil
            ? `Como usar a aplicação. Só aparece o que o seu papel (${ROTULOS_PAPEL[perfil.papel].toLowerCase()}) pode fazer.`
            : 'Como usar a aplicação.'
        }
      />
      <div className="mb-6 max-w-xl">
        <Input
          rotulo="Pesquisar na ajuda"
          type="search"
          placeholder="Por exemplo: devolver, QR, exportar"
          value={pesquisa}
          onChange={(e) => setPesquisa(e.target.value)}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
        {!pesquisa && (
          <nav aria-label="Índice da ajuda" className="hidden lg:block">
            <ul className="sticky top-6 flex flex-col gap-1 text-sm">
              {seccoes.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="block py-1 text-marinho hover:underline">
                    {s.titulo}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className={pesquisa ? 'lg:col-span-2' : undefined}>
          {seccoes.length === 0 ? (
            <Card>
              <CardBody>
                <p className="text-sm">Nada na ajuda corresponde a "{pesquisa}". Experimente outra palavra.</p>
              </CardBody>
            </Card>
          ) : (
            seccoes.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-titulo`} className="mb-8 scroll-mt-6">
                <h2 id={`${s.id}-titulo`} className="mb-3 text-xl">
                  {s.titulo}
                </h2>
                <div className="flex flex-col gap-3">
                  {s.topicos.map((t) => (
                    <Card key={t.id}>
                      <CardBody>
                        <h3 className="text-base font-semibold text-marinho">{t.titulo}</h3>
                        <div className="mt-2 flex flex-col gap-2 text-sm">
                          {t.texto.map((p, i) => (
                            <p key={i}>{p}</p>
                          ))}
                          {t.passos && (
                            <ol className="list-decimal pl-5">
                              {t.passos.map((p, i) => (
                                <li key={i} className="mb-1">
                                  {p}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                        {t.rota && (
                          <Link to={t.rota} className="mt-3 inline-block text-sm font-semibold text-destaque hover:underline">
                            Abrir este ecrã
                          </Link>
                        )}
                      </CardBody>
                    </Card>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </>
  )
}
