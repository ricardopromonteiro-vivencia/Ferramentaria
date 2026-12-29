# Colocação em produção

Lista pela ordem em que as coisas devem ser feitas. Os detalhes de cada passo estão nos documentos indicados.

## 1. Supabase

1. Criar o projeto e copiar o URL e a chave pública (anon) em Project Settings > API.
2. No SQL Editor, executar por ordem todos os ficheiros de `supabase/migrations/` (de `20261215000001` a `20261215000017`). Depois de cada migração, executar o teste com o mesmo número em `supabase/tests/`. Detalhes em [configuracao-supabase.md](configuracao-supabase.md).
3. Em Authentication, definir o URL do site (Site URL) com o endereço do Netlify e acrescentar esse endereço a Redirect URLs. Sem isto, os emails de confirmação e de recuperação da palavra-passe apontam para o sítio errado.
4. Em Authentication > Sign In / Providers, desligar **Allow new users to sign up**. A aplicação já não tem registo público, mas sem isto qualquer pessoa com a chave pública ainda consegue criar contas diretamente na API. O administrador continua a criar contas porque a função usa a chave de serviço.
5. Publicar a função que cria utilizadores (ver [configuracao-supabase.md](configuracao-supabase.md), secção 3p): `npx supabase functions deploy criar-utilizador`.
6. Notificações push: ativar `pg_cron` e `pg_net`, gerar as chaves VAPID, publicar a Edge Function e agendar o envio. Ver [notificacoes.md](notificacoes.md).

## 2. Netlify

Ligar o repositório do GitHub. O `netlify.toml` já define o comando de build, a pasta `dist` e o redirecionamento das rotas para `index.html`. Em Site configuration > Environment variables:

| Variável | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Chave pública (anon ou publishable) |
| `VITE_APP_URL` | Endereço público da aplicação, usado nas etiquetas QR e tags NFC |
| `VITE_VAPID_PUBLIC_KEY` | Chave pública VAPID das notificações |

Nunca colocar aqui a chave `service_role` nem a chave privada VAPID. As variáveis `VITE_*` entram no código enviado para o navegador.

Depois de alterar variáveis, é preciso um novo deploy para terem efeito.

## 3. Primeiro administrador

1. No Supabase, em Authentication > Users > Add user > Create new user, criar a conta do administrador (email e palavra-passe, com Auto Confirm User ligado).
2. Editar o email em `supabase/scripts/criar_primeiro_administrador.sql` e executá-lo no SQL Editor.
3. Terminar a sessão e entrar de novo.

Daí em diante, o administrador promove os restantes utilizadores em "Utilizadores". As contas novas são criadas pelo administrador e entram sempre como utilizador.

## 4. Etiquetas

Com `VITE_APP_URL` definido, imprimir as etiquetas em "Etiquetas" e colá-las nas ferramentas. Ver [leitura-e-etiquetas.md](leitura-e-etiquetas.md).

## 5. Instalar no telemóvel

A aplicação é instalável: no Chrome (Android) usar "Instalar aplicação" ou "Adicionar ao ecrã principal"; no Safari (iPhone) usar Partilhar > "Adicionar ao ecrã principal". As notificações push no iPhone só funcionam com a aplicação instalada assim.

## Decisões a conhecer

- **Sem modo offline.** A aplicação precisa de internet. O service worker (`public/sw.js`) só trata das notificações push e não guarda páginas em cache, por isso nunca fica uma versão antiga presa num dispositivo. Sem ligação, aparece o aviso "Sem ligação à internet" no topo.
- **Ícones.** Os ícones em `public/icones/` são gerados a partir de `public/favicon.svg` com `npm run icones:gerar` (precisa do Chrome ou do Edge instalado). Para mudar o desenho, alterar o SVG e voltar a gerar.
- **Segurança.** As regras de acesso estão na base de dados (RLS e funções). O frontend só esconde o que o papel não pode usar.

## Fase futura: login com Microsoft (Entra ID)

Não está implementado. O Supabase suporta-o como fornecedor "Azure" em Authentication > Providers. O que será preciso:

1. No Microsoft Entra ID, registar uma aplicação e definir como Redirect URI o endereço de callback do Supabase (`https://<projeto>.supabase.co/auth/v1/callback`).
2. Criar um segredo de cliente e copiar o Application (client) ID e o Tenant ID.
3. Ativar o fornecedor Azure no Supabase com esses dados, usando o URL do inquilino da Cimertex para só permitir contas da empresa.
4. Acrescentar um botão "Entrar com Microsoft" em `src/pages/auth/Entrar.tsx` que chame `supabase.auth.signInWithOAuth({ provider: 'azure', options: { scopes: 'email' } })`.

O perfil é criado automaticamente no primeiro acesso, como utilizador, tal como nas contas criadas pelo administrador. Com o registo desligado no Supabase, o início de sessão Microsoft só funciona para quem já tem conta, por isso há que decidir isto antes de ativar. Quem já tem conta por email deve entrar com o mesmo email para as contas ficarem associadas; convém validar isto antes de ativar.

## Aplicação nativa (futura)

O Supabase e as funções SQL já servem qualquer cliente. Uma aplicação nativa só precisa de reutilizar a mesma API, e o push passaria a usar FCM/APNs em vez de Web Push.

## Testes

| Comando | O que verifica |
| --- | --- |
| `npm test` | Testes unitários e de componentes |
| `npm run lint` | Lint |
| `npm run e2e` | Testes de ponta a ponta no navegador, com um Supabase simulado (precisa do Chrome ou do Edge; `E2E_CANAL=msedge` para usar o Edge) |
| Testes SQL | Ficheiros em `supabase/tests/`, executados no SQL Editor |

## 6. Segurança

Percorrer a lista de [seguranca.md](seguranca.md), na secção "O que só se configura no painel do Supabase", e executar `supabase/tests/0017_seguranca.sql`.
