# Notificações e push

Há dois canais, e o segundo é opcional:

1. **Dentro da aplicação** (menu Notificações, com o número de avisos por ler). Funciona logo que a migração `0010` e o agendamento estão feitos.
2. **Push no dispositivo** (avisos no telemóvel ou no computador, mesmo com a aplicação fechada). Precisa de chaves VAPID e de uma Edge Function.

## Que avisos existem

| Aviso | Para quem | Quando |
| --- | --- | --- |
| Vencimento (inspeção, licença, manutenção, calibração) | Administradores e responsáveis | No primeiro aviso configurado em que a data já entrou (por defeito, 30, 15 e 7 dias antes), no dia do vencimento, e uma vez quando vence |
| Devolução em atraso | O utilizador, todos os dias até devolver. Administradores e responsáveis, uma vez | Quando a data prevista de devolução passa. Entregas indeterminadas nunca estão em atraso |
| Reserva em conflito | Quem tem a ferramenta, e administradores e responsáveis, uma vez | Quando uma reserva começa e a ferramenta ainda está na posse de outra pessoa |
| Ferramenta transferida | Quem a tinha | Logo que outra pessoa a levanta |

Regras:

- Se um alerta for criado já dentro do prazo (por exemplo, a 5 dias de vencer com avisos 30, 15 e 7), recebe-se o aviso que já se aplica (7 dias), e não se perde nenhum.
- Cada aviso só é criado uma vez por destinatário. Renovar a data de vencimento começa um ciclo novo.
- Os avisos automáticos só são criados entre as 08:00 e as 20:00 de Lisboa, para não haver alertas de madrugada. A transferência é imediata.
- Contas desativadas e ferramentas arquivadas não geram avisos.

## Configurar (uma vez)

### 1. Base de dados

No SQL Editor, por ordem: `supabase/migrations/20261215000010_notificacoes.sql` e depois `supabase/tests/0010_notificacoes.sql`.

### 2. Agendamento

1. Supabase > Database > Extensions: ativar **pg_cron** e **pg_net**.
2. Abrir `supabase/scripts/agendar_notificacoes.sql`, preencher o endereço do projeto e o segredo (passo 3), e executar no SQL Editor. **Não grave o ficheiro preenchido no repositório.**

Sem o agendamento, nenhum aviso automático é criado.

### 3. Push (opcional)

1. Gerar as chaves: `npm run vapid:gerar`. Mostra a chave pública, a privada e um segredo para o agendamento.
2. Chave pública na aplicação: `VITE_VAPID_PUBLIC_KEY` no `.env.local` e nas variáveis do Netlify, e novo deploy.
3. Segredos da função (a chave privada nunca vai para a aplicação nem para o repositório):

   ```
   npx supabase login
   npx supabase link --project-ref winbvnfguubvjxohtcpo
   npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:ti@suaempresa.pt CRON_SECRET=...
   npx supabase functions deploy enviar-push --no-verify-jwt
   ```

   (Os valores vêm do comando do passo 1.) `--no-verify-jwt` porque a função é chamada pelo agendamento com o segredo `CRON_SECRET`, e não com a sessão de um utilizador.
4. Usar o mesmo `CRON_SECRET` em `agendar_notificacoes.sql`.

### 4. Verificar

1. Abrir a aplicação publicada (HTTPS), ir a **O meu perfil > Notificações neste dispositivo** e tocar em **Ativar notificações**.
2. Tocar em **Enviar notificação de teste**. A notificação aparece em Notificações logo, e no dispositivo em cerca de 2 minutos.
3. Se não chegar, ver:
   - Agendamentos e últimas execuções: as consultas estão no fim de `agendar_notificacoes.sql`.
   - Edge Functions > enviar-push > Logs. Respostas da função: `401` (o segredo do agendamento não coincide com `CRON_SECRET`), `500` com "chaves VAPID" (segredos em falta ou inválidos).
   - Se mudar as chaves VAPID, os dispositivos já ativados deixam de funcionar e cada utilizador tem de ativar outra vez.

## iPhone e iPad

O Safari só permite push a aplicações instaladas no ecrã principal, com iOS 16.4 ou superior:

1. Abrir a aplicação no Safari.
2. Partilhar > Adicionar ao ecrã principal.
3. Abrir a aplicação a partir do ícone, ir a O meu perfil e ativar as notificações.

Os ícones da aplicação instalada são provisórios; os definitivos, gerados a partir do logótipo, chegam na Task 15.

## Segurança

- As chaves de cada dispositivo (endereço e chaves de cifra) só são lidas pela Edge Function, com a chave de serviço. Nenhum utilizador, nem o administrador, as consulta.
- Cada utilizador só vê as suas notificações e os seus dispositivos.
- Ao terminar a sessão, o dispositivo deixa de receber os avisos dessa conta.
- O conteúdo do push é cifrado de ponta a ponta (RFC 8291) e o servidor identifica-se com VAPID (RFC 8292).
- A função só responde a quem tem o segredo `CRON_SECRET`.
- Só são aceites dispositivos de serviços de push conhecidos (Chrome, Edge e Android; Firefox; Safari; Windows), no máximo 10 por utilizador. A função nunca contacta outros endereços.
