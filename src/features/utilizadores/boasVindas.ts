export type DadosBoasVindas = {
  nome: string
  email: string
  palavraPasse: string
  /** Endereço da aplicação, para onde o utilizador vai entrar. */
  url: string
  /** Quem criou a conta, para assinar a mensagem. */
  remetente?: string
}

/** Assunto e corpo do email com as credenciais de entrada. */
export function montarEmailBoasVindas(d: DadosBoasVindas): { assunto: string; corpo: string } {
  const primeiroNome = d.nome.trim().split(/\s+/)[0] || d.nome
  const linhas = [
    `Olá ${primeiroNome},`,
    '',
    'Bem-vindo(a) à Ferramentaria Cimertex. A sua conta foi criada.',
    '',
    'Para entrar, use estes dados:',
    `Endereço: ${d.url}`,
    `Email: ${d.email}`,
    `Palavra-passe: ${d.palavraPasse}`,
    '',
    'Depois de entrar, pode alterar a palavra-passe em "O meu perfil", na secção "Alterar palavra-passe".',
    '',
    'Cumprimentos,',
    d.remetente?.trim() || 'A administração',
  ]
  return { assunto: 'Acesso à Ferramentaria Cimertex', corpo: linhas.join('\n') }
}

/** Ligação mailto: abre o programa de email do dispositivo com a mensagem já escrita. */
export function ligacaoMailto(destinatario: string, assunto: string, corpo: string): string {
  const texto = corpo.replace(/\r?\n/g, '\r\n')
  return `mailto:${encodeURIComponent(destinatario).replace(/%40/g, '@')}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`
}

/** Abre o programa de email. Separado para poder ser substituído nos testes. */
export function abrirProgramaEmail(ligacao: string): void {
  window.location.href = ligacao
}
