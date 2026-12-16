/** Mensagens em português para os erros de acesso à câmara. */
export function mensagemErroCamara(erro: unknown): string {
  const nome = (erro as { name?: string } | null)?.name
  if (nome === 'NotAllowedError' || nome === 'SecurityError')
    return 'A permissão para usar a câmara foi recusada. Permita o acesso nas definições do browser e tente novamente.'
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError')
    return 'Não foi encontrada nenhuma câmara neste dispositivo.'
  if (nome === 'NotReadableError' || nome === 'AbortError')
    return 'Não foi possível aceder à câmara. Verifique se outra aplicação a está a usar.'
  if (erro instanceof ErroCamara) return erro.message
  return 'Não foi possível iniciar a câmara.'
}

export class ErroCamara extends Error {}

/** A câmara só está disponível em ligações seguras (HTTPS) e em browsers com suporte. */
export function cameraDisponivel(): { disponivel: boolean; motivo?: string } {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    const seguro = typeof window === 'undefined' || window.isSecureContext
    return {
      disponivel: false,
      motivo: seguro
        ? 'Este browser não permite usar a câmara.'
        : 'A câmara só funciona numa ligação segura (HTTPS).',
    }
  }
  return { disponivel: true }
}
