import { Link } from 'react-router-dom'
import { classesBotao, PageHeader } from '../components/ui'

export function NaoEncontrado() {
  return (
    <>
      <PageHeader titulo="Página não encontrada" descricao="O endereço que abriu não existe ou foi removido." />
      <Link to="/" className={classesBotao()}>
        Voltar ao início
      </Link>
    </>
  )
}
