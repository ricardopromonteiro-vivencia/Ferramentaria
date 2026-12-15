import { Card, CardBody, PageHeader } from '../components/ui'

type EmConstrucaoProps = {
  titulo: string
  descricao: string
}

export function EmConstrucao({ titulo, descricao }: EmConstrucaoProps) {
  return (
    <>
      <PageHeader titulo={titulo} descricao={descricao} />
      <Card>
        <CardBody>
          <p className="text-sm text-texto-suave">Esta área está em desenvolvimento.</p>
        </CardBody>
      </Card>
    </>
  )
}
