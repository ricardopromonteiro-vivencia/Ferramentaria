# Configuração do Supabase

Projeto: `https://winbvnfguubvjxohtcpo.supabase.co`

As migrações estão em `supabase/migrations` e devem ser executadas **por ordem de nome**, uma única vez cada, no **SQL Editor** do Supabase (Dashboard > SQL Editor > New query > colar > Run).

## 1. Chaves no projeto

1. Supabase > Project Settings > API Keys.
2. Copie a chave pública: **anon** (legacy) ou **publishable** (`sb_publishable_...`).
3. Coloque-a em `.env.local` na variável `VITE_SUPABASE_ANON_KEY` e reinicie `npm run dev`.
4. No Netlify, defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em Site configuration > Environment variables, e faça novo deploy.

Nunca use a chave `service_role` / `secret` no frontend, no `.env.local` ou no Netlify.

## 2. Migração da Task 2 (perfis e papéis)

Execute `supabase/migrations/20261215000001_perfis_e_papeis.sql`.

Cria:

- Tipo `papel` (`utilizador`, `responsavel`, `administrador`) e tabela `perfis`.
- Trigger que cria o perfil com o papel `utilizador` em cada registo.
- Trigger que impede quem não é administrador de alterar papéis, estado ou email, e que garante que existe sempre um administrador ativo.
- Regras de acesso (RLS): só utilizadores autenticados e ativos leem perfis; cada um altera só o próprio nome; o administrador altera tudo.

## 3. Verificar as regras de acesso

Execute `supabase/tests/0001_perfis_rls.sql`.

- O script corre numa transação e faz `rollback` no fim: não deixa dados.
- Sucesso: o editor termina sem erro ("Success").
- Falha: aparece um erro a começar por `FALHOU n`, com a descrição do teste.

## 3b. Migração da Task 4 (ferramentas, categorias e auditoria)

Execute `supabase/migrations/20261215000002_ferramentas_e_auditoria.sql` e depois o teste `supabase/tests/0002_ferramentas_rls.sql`.

Cria:

- Tabelas `categorias` e `ferramentas`, com código interno e ID de rastreamento únicos (sem distinguir maiúsculas).
- Tabela `auditoria`, preenchida automaticamente em cada criação, alteração ou remoção de perfis, categorias e ferramentas. Guarda os valores antes e depois, os campos alterados e o autor. Não pode ser alterada nem apagada.
- Disponibilidade e posse só mudam através de funções da aplicação (tasks seguintes), nunca por edição direta.
- Funções `remover_ferramenta` (apaga se não tiver histórico, arquiva se tiver), `arquivar_ferramenta` e `restaurar_ferramenta`.

## 3c. Migração da Task 5 (fotos e anexos)

Execute `supabase/migrations/20261215000003_fotos_e_anexos.sql` e depois o teste `supabase/tests/0003_anexos_rls.sql`.

Cria:

- Buckets privados no Storage: `fotos` (WebP ou JPEG, máx. 2 MB) e `anexos` (PDF, Word, Excel, texto e imagens, máx. 20 MB). Os ficheiros são abertos com ligações temporárias de 1 hora.
- Tabela `anexos`, com auditoria. A primeira foto passa automaticamente a principal; ao remover a principal, a seguinte toma o lugar.
- Ferramentas com anexos são arquivadas em vez de apagadas.
- Regras: qualquer utilizador ativo vê fotos e documentos; só administrador e responsável carregam e removem.

As imagens são otimizadas no browser antes de carregar:

| Tipo | Lado máximo | Formato | Tamanho típico |
| --- | --- | --- | --- |
| Fotografia | 1280 px | WebP (JPEG em browsers antigos) | 100 a 200 KB |
| Miniatura (listas) | 320 px | WebP | 4 a 15 KB |
| Imagem de documento | 2000 px | WebP | 300 a 600 KB |

Os metadados das fotografias (incluindo localização GPS) são removidos.

**Verificação manual do Storage** (as políticas do Storage não são cobertas pelo teste SQL):

1. Com um responsável, abra uma ferramenta, separador "Fotos e anexos", e carregue uma fotografia e um PDF.
2. Em Supabase > Storage, confirme os ficheiros em `fotos/<id da ferramenta>/` e `anexos/<id da ferramenta>/`.
3. Entre com um utilizador: vê e abre os ficheiros, mas não tem botões para carregar ou remover.

## 3d. Migração da Task 6 (levantamento, devolução e atribuição)

Execute `supabase/migrations/20261215000004_utilizacoes.sql` e depois o teste `supabase/tests/0004_utilizacoes.sql`.

Cria:

- Tabela `utilizacoes`: cada linha é um período em que um utilizador teve a ferramenta (início, devolução prevista ou indeterminada, devolução e notas). Está sob auditoria.
- Um índice único garante no máximo uma utilização aberta por ferramenta, mesmo com pedidos simultâneos.
- Funções `levantar_ferramenta`, `devolver_ferramenta` e `atribuir_ferramenta`. São a única forma de mudar a posse: a tabela só aceita leitura direta.
- Regras: qualquer utilizador ativo levanta para si e devolve o que tem; administrador e responsável atribuem, transferem e devolvem por outros. Ferramentas arquivadas ou indisponíveis não se levantam.
- Todos os utilizadores ativos veem quem tem cada ferramenta e a data prevista de devolução, para saberem quando fica livre.

### 3e. Transferência direta (complemento da Task 6)

Execute `supabase/migrations/20261215000005_transferencia_direta.sql` e depois o teste `supabase/tests/0005_transferencia_direta.sql`. Esta migração substitui as funções `levantar_ferramenta` e `atribuir_ferramenta` da migração anterior, por isso corra-a depois da `0004`.

- Qualquer utilizador pode levantar uma ferramenta que está na posse de outra pessoa. A posse passa para si e o registo da pessoa anterior fica fechado com a nota "Transferida para <nome>". Não é preciso passar pela ferramentaria.
- A aplicação indica à base de dados quem viu como detentor. Se a ferramenta tiver mudado de mãos entretanto, o pedido é recusado com um aviso, para ninguém a tirar a outra pessoa sem querer.
- Fica tudo no histórico de utilização e na auditoria.

## 3f. Migração da Task 8 (estado indisponível e histórico de estado)

Execute `supabase/migrations/20261215000006_estado.sql` e depois o teste `supabase/tests/0006_estado.sql`.

Cria:

- Tabela `historico_estado`: cada vez que uma ferramenta fica indisponível, muda de motivo, volta a estar disponível ou muda de estado de conservação, fica registado quando, por quem e porquê. As ferramentas já existentes ficam com o seu estado inicial registado.
- Função `marcar_indisponivel`: motivo (em reparação, abatida, perdida, incompleta) e **nota obrigatória**. Bloqueia novos levantamentos. Se a ferramenta estiver na posse de alguém, a devolução fica registada automaticamente, com a nota "Devolução forçada".
- Funções `tornar_disponivel` e `registar_conservacao`. Só administrador e responsável as executam.
- O estado de conservação deixa de se poder alterar por edição direta da ferramenta. Altera-se com "Registar conservação" na ficha, para ficar sempre no histórico.
- Uma ferramenta com alterações de estado é arquivada em vez de apagada. O estado inicial, sozinho, não conta como histórico.

## 3g. Migração da Task 9 (manutenção, inspeções, licenças e alertas)

Execute `supabase/migrations/20261215000007_manutencao.sql` e depois o teste `supabase/tests/0007_manutencao.sql`.

Cria:

- Tabela `eventos_manutencao`: renovações, reparações, inspeções e licenças, com data, validade, responsável ou entidade, notas e um documento já carregado da ferramenta.
- Tabela `alertas_config`: um alerta por tipo (inspeção, licença, manutenção, calibração) em cada ferramenta, com data de vencimento e até 6 avisos antes (1 a 365 dias). Por defeito avisa a 30, 15 e 7 dias, e no dia do vencimento.
- Função `registar_evento_manutencao`: regista o evento e, se pedido, atualiza o alerta com a nova validade (inspeção para o alerta de inspeção, licença para licença, renovação e reparação para manutenção).
- Regras: todos veem os registos e os alertas; só administrador e responsável criam, corrigem e removem. Tudo fica na auditoria.
- Uma ferramenta com registos de manutenção é arquivada em vez de apagada.

Os avisos automáticos por notificação (push e dentro da app) chegam na Task 12. Até lá, os vencimentos aparecem na ficha da ferramenta e na página "A vencer e vencidos".

## 3h. Migração da Task 10 (reservas informativas)

Execute `supabase/migrations/20261215000008_reservas.sql` e depois o teste `supabase/tests/0008_reservas.sql`.

Cria:

- Tabela `reservas`: ferramenta, utilizador, início, fim e notas. Os cancelamentos ficam registados (quem e quando), nada se apaga. Tudo fica na auditoria.
- Funções `criar_reserva` e `cancelar_reserva`, a única forma de escrever na tabela.
- Regras: qualquer utilizador ativo reserva para si, com o fim no futuro e no máximo 366 dias. Só o autor, ou um responsável ou administrador, cancela uma reserva que ainda não terminou. Não se reservam ferramentas arquivadas.
- As reservas **são só informativas**: podem sobrepor-se e nunca bloqueiam levantamentos. Todos os utilizadores ativos veem as reservas.
- Uma ferramenta com reservas é arquivada em vez de apagada.

O aviso à pessoa que ainda tem a ferramenta, quando uma reserva começa, chega na Task 12 (notificações).

## 3i. Migração da Task 11 (consulta da auditoria)

Execute `supabase/migrations/20261215000009_consulta_auditoria.sql` e depois o teste `supabase/tests/0009_consulta_auditoria.sql`.

Cria a função `listar_auditoria`, usada pelo ecrã "Auditoria": devolve as entradas do mais recente para o mais antigo, com filtros (datas, entidade, ação, utilizador, ferramenta) e paginação de 25 em 25, mais o total. Corre com as permissões de quem consulta, por isso só administrador e responsável obtêm resultados. O filtro por ferramenta inclui o que lhe pertence: utilizações, manutenção, anexos, alertas e reservas.

A auditoria continua só de leitura: ninguém, nem o administrador, a altera ou apaga.

Fica registado na auditoria: ferramentas, categorias, contas (papéis e estado), anexos, utilizações, manutenção, alertas e reservas. O histórico de estado tem a sua própria tabela, no separador "Estado" de cada ferramenta.

## 3j. Migração da Task 12 (notificações)

Execute `supabase/migrations/20261215000010_notificacoes.sql` e depois o teste `supabase/tests/0010_notificacoes.sql`. Os passos seguintes (agendamento, chaves VAPID, Edge Function) estão em [notificacoes.md](notificacoes.md).

## 3k. Migração da Task 13 (dashboard)

No SQL Editor, execute `supabase/migrations/20261215000011_dashboard.sql` e depois `supabase/tests/0011_dashboard.sql`. A função `dashboard_utilizacao` só responde a administradores e responsáveis e limita o período a 400 dias.

## 3l. Migração das ferramentas pessoais
No SQL Editor, execute supabase/migrations/20261215000012_calibracao.sql (se ainda não o fez), depois supabase/migrations/20261215000013_ferramentas_pessoais.sql e por fim supabase/tests/0013_ferramentas_pessoais.sql. Acrescenta a coluna dono_id às ferramentas: com dono, a ferramenta é pessoal (posse permanente), só o dono e a gestão a veem e não pode ser levantada nem reservada. A migração redefine gerar_notificacoes (avisos de vencimento também para o dono) e dashboard_utilizacao (ignora as pessoais).

## 4. Autenticação

Authentication > Sign In / Providers > **Email**:

- Enable Email provider: ligado.
- Confirm email: recomendado ligado (o utilizador confirma o email antes de entrar).
- Minimum password length: **12**.
- Password requirements: **Lowercase, uppercase letters, digits and symbols** (igual à validação da app: src/lib/validacao.ts).

Authentication > **URL Configuration**:

- Site URL: o endereço do Netlify, por exemplo `https://ferramentaria-cimertex.netlify.app`.
- Redirect URLs (adicionar as duas):
  - `http://localhost:5173/**`
  - `https://ferramentaria-cimertex.netlify.app/**` (substituir pelo domínio real)

Sem estes endereços, as ligações de confirmação e de recuperação de palavra-passe não voltam à aplicação.

### Envio de emails

O serviço de email incluído no Supabase tem um limite muito baixo de envios por hora e serve só para testes. Para 50 utilizadores, configure um SMTP próprio em Authentication > Emails > SMTP Settings (por exemplo, a conta Microsoft 365 da empresa ou um serviço como Resend).

### Modelos de email em português (opcional)

Authentication > Emails > Templates.

**Confirm signup**, assunto `Confirme a sua conta - Ferramentaria Cimertex`:

```html
<h2>Confirme a sua conta</h2>
<p>Clique na ligação abaixo para confirmar o seu email e ativar a conta na Ferramentaria Cimertex.</p>
<p><a href="{{ .ConfirmationURL }}">Confirmar email</a></p>
<p>Se não pediu esta conta, ignore esta mensagem.</p>
```

**Reset password**, assunto `Recuperar palavra-passe - Ferramentaria Cimertex`:

```html
<h2>Recuperar palavra-passe</h2>
<p>Clique na ligação abaixo para definir uma nova palavra-passe.</p>
<p><a href="{{ .ConfirmationURL }}">Definir nova palavra-passe</a></p>
<p>Se não pediu a recuperação, ignore esta mensagem.</p>
```

## 5. Primeiro administrador

1. No Supabase, em Authentication > Users > Add user > Create new user, crie a conta com o email do administrador e uma palavra-passe, com Auto Confirm User ligado.
2. Abra `supabase/scripts/criar_primeiro_administrador.sql`, substitua o email e execute no SQL Editor.
3. Saia e volte a entrar na aplicação (ou recarregue a página). Passa a ver as áreas de gestão.

Os restantes papéis são atribuídos pelo administrador na área "Utilizadores" (Task 3).

## 6. Tipos TypeScript (opcional)

Os tipos em `src/lib/database.types.ts` são mantidos à mão. Podem ser gerados a partir da base de dados com:

```
npx supabase login
npx supabase gen types typescript --project-id winbvnfguubvjxohtcpo > src/lib/database.types.ts
```

## 3m. Alerta de calibração

No SQL Editor, execute supabase/migrations/20261215000014_alerta_calibracao.sql (depois da 0013). Acrescenta o tipo de alerta Calibração. Os registos de calibração com validade passam a atualizar o alerta de calibração (antes atualizavam o de manutenção), e os avisos de vencimento dizem Calibração. Os alertas de manutenção já existentes não são alterados.

## 3n. Estado do equipamento ao levantar

No SQL Editor, execute supabase/migrations/20261215000015_estado_ao_levantar.sql (depois da 0014) e depois supabase/tests/0015_estado_ao_levantar.sql. A função levantar_ferramenta ganha o parâmetro p_estado_conservacao. A aplicação exige-o ao levantar. Se for diferente do estado registado, a ferramenta passa a ter esse estado e fica uma entrada no histórico de estado. Na base de dados o parâmetro é opcional, para não quebrar chamadas antigas.

## 3o. Estado do equipamento ao atribuir e transferir

No SQL Editor, execute supabase/migrations/20261215000016_estado_ao_atribuir.sql (depois da 0015) e depois supabase/tests/0016_estado_ao_atribuir.sql. A função atribuir_ferramenta, usada também na transferência, ganha o parâmetro p_estado_conservacao, e a aplicação exige-o. A lógica comum com o levantamento fica numa função interna. Na base de dados o parâmetro continua opcional.

## 3p. Criação de contas pelo administrador

A aplicação deixou de ter registo público. Só o administrador cria contas, em **Utilizadores > Criar utilizador** (nome e email).

1. Publicar a função (uma vez, e depois de qualquer alteração): `npx supabase functions deploy criar-utilizador`. Não precisa de segredos novos: usa os que o Supabase já dá às funções.
2. Em Authentication > Sign In / Providers, desligar **Allow new users to sign up**. Este passo é essencial: sem ele, quem tiver a chave pública ainda cria contas diretamente na API. A criação pelo administrador continua a funcionar porque corre com a chave de serviço, dentro da função.

Como funciona:
- A função confirma que quem chama é um administrador ativo e valida o nome e o email.
- Gera uma palavra-passe de 14 caracteres (minúsculas, maiúsculas, números e símbolos, sem 0/O/1/l/I), cria a conta com o email já confirmado e o papel utilizador, e devolve a palavra-passe uma única vez. Não a guarda nem a escreve em logs.
- Depois de criar, a aplicação mostra as credenciais e o botão **Enviar email**, que abre o programa de email do dispositivo (Outlook, Gmail, etc.) com a mensagem de boas-vindas já escrita, incluindo o endereço, o email, a palavra-passe e a indicação de a alterar em "O meu perfil".
- Se a janela for fechada sem enviar, a palavra-passe já não se pode consultar. O utilizador pode usar "Esqueceu-se da palavra-passe?" no ecrã de entrada.

## 3q. Reforço de segurança

No SQL Editor, execute supabase/migrations/20261215000017_seguranca.sql (depois da 0016) e depois supabase/tests/0017_seguranca.sql. A migração acrescenta o limite de pedidos no servidor (tabela limites_pedidos e função consumir_limite, só para as Edge Functions e para funções da base de dados), restringe os endereços de push a serviços conhecidos, limita a 10 os dispositivos por utilizador e a 5 por hora as notificações de teste, e retira a execução de funções de trigger aos papéis da API. Depois de a executar, volte a publicar as funções: npx supabase functions deploy criar-utilizador e npx supabase functions deploy enviar-push --no-verify-jwt. O ficheiro docs/seguranca.md resume tudo.
