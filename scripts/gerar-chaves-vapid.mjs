// Gera um par de chaves VAPID para as notificações push. Executar uma única vez: npm run vapid:gerar
// A chave pública vai para a aplicação (VITE_VAPID_PUBLIC_KEY); a privada só para os segredos do Supabase.
import { generateKeyPairSync, randomBytes } from 'node:crypto'

const base64url = (bytes) => Buffer.from(bytes).toString('base64url')

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const jwk = privateKey.export({ format: 'jwk' })

// Chave pública no formato "ponto não comprimido": 0x04, x, y (65 bytes)
const publica = base64url(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]))
const privada = jwk.d
const segredoAgendamento = base64url(randomBytes(32))

console.log(`
Chaves geradas. Guarde-as já: a chave privada não volta a ser mostrada.

1) Aplicação (ficheiro .env.local e variáveis do Netlify):
   VITE_VAPID_PUBLIC_KEY=${publica}

2) Segredos da Edge Function (nunca no repositório, nunca no Netlify):
   npx supabase secrets set VAPID_PUBLIC_KEY=${publica} VAPID_PRIVATE_KEY=${privada} VAPID_SUBJECT=mailto:ti@suaempresa.pt CRON_SECRET=${segredoAgendamento}

3) Agendamento: use o mesmo valor de CRON_SECRET em supabase/scripts/agendar_notificacoes.sql
   (<SEGREDO_DO_AGENDAMENTO>), sem gravar o ficheiro preenchido no repositório.

Se mudar estas chaves mais tarde, os dispositivos já ativados deixam de receber push e cada
utilizador tem de ativar as notificações outra vez.
`)
