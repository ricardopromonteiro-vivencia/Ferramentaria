# Segurança

Resumo da auditoria, do que a aplicação já faz e do que só se configura no painel do Supabase.

## Regras da palavra-passe

| Onde | Regra |
| --- | --- |
| Aplicação (alterar em "O meu perfil", nova palavra-passe depois da recuperação) | Mínimo de 12 caracteres, com maiúsculas, minúsculas, números e símbolos. |
| Supabase Auth (Authentication > Sign In / Providers > Email) | Mínimo 12 e "Lowercase, uppercase letters, digits and symbols" (confirmado no painel). A regra do servidor é a que conta: a da aplicação só dá a mensagem mais cedo. As duas têm de coincidir, senão o utilizador passa a validação da aplicação e o servidor recusa. |
| Palavra-passe gerada ao criar utilizador | 14 caracteres aleatórios (minúsculas, maiúsculas, números e símbolos, sem 0/O/1/l/I), cerca de 85 bits. Gerada no servidor com o gerador seguro do sistema. |

Não existe: verificação contra palavras-passe divulgadas ("Prevent use of leaked passwords", só no plano Pro do Supabase), segundo fator (MFA), nem bloqueio da conta após falhas (há limite por IP, ver abaixo).

Ao mudar a regra no painel, mude também `MIN_PALAVRA_PASSE` e a validação em `src/lib/validacao.ts`, e o gerador em `supabase/functions/criar-utilizador/logica.ts` (um teste confirma que as palavras-passe geradas cumprem a regra da aplicação).

## Injeção de SQL

Sem pontos de entrada:
- O acesso aos dados é feito com `supabase-js`, que envia parâmetros ao PostgREST. Nenhum filtro é montado com texto do utilizador (não há `.or()`, `.filter()` nem `.ilike()` com valores interpolados). As pesquisas da aplicação filtram no cliente.
- As funções SQL recebem argumentos tipados (uuid, datas, enums). Nenhuma usa SQL dinâmico (`execute`, `format`).
- Todas as funções `security definer` têm `search_path` fixo, o que evita o sequestro de funções e tabelas.

O teste `supabase/tests/0017_seguranca.sql` confirma isto na base de dados (RLS, privilégios do `anon`, `search_path`, buckets privados).

## Controlo de acesso

- RLS ligado nas 13 tabelas, com permissões por coluna. Só as funções da aplicação alteram o estado das ferramentas.
- O papel `anon` (sem sessão) não acede a nenhuma tabela nem função.
- O papel nunca vem do cliente: `proteger_perfil` bloqueia a escalada de privilégios e garante sempre um administrador ativo.
- Uma conta desativada perde o acesso aos dados de imediato (a RLS verifica `e_ativo()`), mesmo que a sessão ainda não tenha expirado.
- Ficheiros: buckets privados, com limite de tamanho e de tipos (sem HTML nem SVG), e ligações assinadas de curta duração.
- Auditoria só de leitura para a gestão e sem alteração nem remoção possíveis.
- Não há registo público. Só o administrador cria contas, pela função `criar-utilizador`, que valida o papel no servidor.

## Limite de pedidos (rate limiting)

| O quê | Limite | Onde |
| --- | --- | --- |
| Início de sessão, recuperação de palavra-passe, renovação de sessão | Por IP, definido pelo Supabase Auth | Painel: Authentication > Rate Limits. Recomendado baixar o início de sessão para cerca de 10 por 5 minutos. |
| Criar utilizador | 60 pedidos por hora por administrador (conta também os recusados) | Função `criar-utilizador` + `consumir_limite` |
| Notificação de teste | 5 por hora por utilizador | `enviar_notificacao_teste` |
| Dispositivos com push | 10 por utilizador e 20 registos por hora | `guardar_subscricao_push` |

Os pedidos normais à API de dados (leitura e escrita nas tabelas) não têm limite no Supabase. A proteção é a RLS e as permissões. Para um limite global seria preciso um serviço à frente da aplicação (por exemplo Cloudflare). O Netlify não o faz no plano gratuito.

## Notificações push (SSRF)

O endereço de cada dispositivo é guardado pelo utilizador e a Edge Function faz um pedido a esse endereço. Foi corrigido: só se aceitam endereços de serviços de push conhecidos (Chrome, Edge e Android; Firefox; Safari; Windows), tanto na base de dados (função e restrição) como na Edge Function antes de contactar o endereço.

## Cabeçalhos HTTP (`netlify.toml`)

- `Content-Security-Policy`: só código da própria aplicação, ligações só à própria aplicação e ao Supabase, sem `frame-ancestors`, `object` nem `base` externos. Testada no navegador contra a versão compilada: nenhuma violação nos ecrãs principais. Se mudar de projeto Supabase ou de fonte de letras, atualize-a.
- `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (só a câmara), `Cross-Origin-Resource-Policy`.

## O que só se configura no painel do Supabase

Marque quando estiver feito:

- [ ] Authentication > Sign In / Providers > **Allow new users to sign up: desligado**.
- [x] Palavra-passe: mínimo 12 e os quatro grupos de carateres. Falta "Prevent use of leaked passwords" (plano Pro).
- [ ] "Require current password when updating" e "Secure password change": desligados. Ligar o primeiro exige que o formulário de alterar palavra-passe peça a atual (hoje não pede).
- [ ] "Enable magic links and email OTP": ligado, mas a aplicação só usa palavra-passe. Desligar reduz a superfície de ataque (testar depois a recuperação de palavra-passe).
- [ ] Authentication > Rate Limits revistos.
- [ ] Authentication > URL Configuration: Site URL e Redirect URLs só com o endereço de produção (retirar `http://localhost:5173/**`).
- [ ] Authentication > Sessions: validade do token (JWT) de 1 hora, rotação de tokens de renovação ligada.
- [ ] Anonymous sign-ins desligado. "Secure password change" ligado.
- [ ] SMTP próprio configurado.
- [ ] Settings > API: só o schema `public` exposto e "Max rows" definido (por exemplo 1000).
- [ ] Settings > Database > "Enforce SSL" ligado.
- [ ] A chave `service_role` e o `CRON_SECRET` nunca no repositório nem no Netlify. Se alguma vez forem expostos, rodar as chaves no painel.
- [ ] Poucos administradores, com palavras-passe fortes.

## Verificar

Em cada instalação e depois de cada migração: executar `supabase/tests/0017_seguranca.sql`. Falha com "FALHOU n" se alguma proteção estiver em falta. Pode ser repetido em produção, porque não deixa dados.

## Riscos conhecidos e aceites

- A sessão fica no armazenamento local do navegador (comportamento normal do `supabase-js`). A CSP reduz o risco de a ler por XSS, mas não o elimina.
- A palavra-passe inicial vai no email, como pedido. Fica na caixa de correio do utilizador. Pode ser tornada de mudança obrigatória no primeiro acesso, se quiser.
- Os nomes e emails de todas as contas são visíveis para todos os utilizadores ativos (necessário para saber quem tem cada ferramenta).
- A criação de uma conta fica na auditoria com o autor "Sistema" e não com o nome do administrador, porque o registo é feito pelo servidor. Se for preciso, o autor pode ser acrescentado.
- Os tipos de letra vêm do Google Fonts: o endereço IP do utilizador chega à Google. Pode-se alojar as letras na aplicação.
- Os documentos Word e Excel antigos (`.doc`, `.xls`) podem ter macros. Só são descarregados, nunca executados pela aplicação.
- A função `ferramenta_tem_historico` responde (verdadeiro ou falso) a qualquer utilizador autenticado sobre um identificador de ferramenta. Os identificadores são aleatórios, por isso o risco é baixo.
