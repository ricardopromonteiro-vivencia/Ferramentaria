import { useId } from 'react'
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'
import { cn } from '../../lib/cn'

const baseControlo =
  'w-full rounded-base border border-linha bg-superficie px-3 text-sm text-texto placeholder:text-texto-suave/70 focus:border-destaque focus:outline-none focus:ring-2 focus:ring-destaque/20 disabled:bg-fundo disabled:text-texto-suave aria-[invalid=true]:border-indisponivel'

type Comum = {
  rotulo: string
  erro?: string
  ajuda?: ReactNode
  obrigatorio?: boolean
}

function Envolvente({
  id,
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  children,
}: Comum & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="rotulo text-xs text-marinho">
        {rotulo}
        {obrigatorio && <span className="text-indisponivel"> (obrigatório)</span>}
      </label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} role="alert" className="text-xs text-indisponivel">
          {erro}
        </p>
      ) : ajuda ? (
        <p id={`${id}-ajuda`} className="text-xs text-texto-suave">
          {ajuda}
        </p>
      ) : null}
    </div>
  )
}

function descricao(id: string, erro?: string, ajuda?: ReactNode) {
  if (erro) return `${id}-erro`
  if (ajuda) return `${id}-ajuda`
  return undefined
}

export function Input({
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  className,
  id: idExterno,
  ...props
}: Comum & InputHTMLAttributes<HTMLInputElement>) {
  const idGerado = useId()
  const id = idExterno ?? idGerado
  return (
    <Envolvente id={id} rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio}>
      <input
        id={id}
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao(id, erro, ajuda)}
        className={cn(baseControlo, 'h-10', className)}
        {...props}
      />
    </Envolvente>
  )
}

export function Select({
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  className,
  children,
  id: idExterno,
  ...props
}: Comum & SelectHTMLAttributes<HTMLSelectElement>) {
  const idGerado = useId()
  const id = idExterno ?? idGerado
  return (
    <Envolvente id={id} rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio}>
      <select
        id={id}
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao(id, erro, ajuda)}
        className={cn(baseControlo, 'h-10', className)}
        {...props}
      >
        {children}
      </select>
    </Envolvente>
  )
}

export function Textarea({
  rotulo,
  erro,
  ajuda,
  obrigatorio,
  className,
  id: idExterno,
  ...props
}: Comum & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const idGerado = useId()
  const id = idExterno ?? idGerado
  return (
    <Envolvente id={id} rotulo={rotulo} erro={erro} ajuda={ajuda} obrigatorio={obrigatorio}>
      <textarea
        id={id}
        required={obrigatorio}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao(id, erro, ajuda)}
        className={cn(baseControlo, 'min-h-24 py-2', className)}
        {...props}
      />
    </Envolvente>
  )
}
