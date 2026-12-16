# Ferramentaria Cimertex

Webapp para gestão das ferramentas da ferramentaria: onde está cada ferramenta, quem a tem, histórico, manutenção, inspeções, licenças, alertas e indicadores de utilização.

Stack: React + Vite + TypeScript, Tailwind, Supabase (base de dados e autenticação), Netlify (alojamento).

## Desenvolvimento

```
npm install
copy .env.example .env.local   # preencher as chaves do Supabase
npm run dev
```

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento (http://localhost:5173) |
| `npm test` | Testes (Vitest) |
| `npm run lint` | Lint (oxlint) |
| `npm run e2e` | Testes de ponta a ponta (Playwright, com Supabase simulado) |
| `npm run icones:gerar` | Gera os ícones PNG a partir de `public/favicon.svg` |
| `npm run build` | Build de produção para `dist/` |
| `npm run vapid:gerar` | Gera as chaves VAPID das notificações push |

## Configuração
- Passos para pôr em produção (Supabase, Netlify, primeiro administrador, login Microsoft futuro): ver [docs/colocacao-em-producao.md](docs/colocacao-em-producao.md).
- Exportações (Excel, CSV, PDF): ver [docs/exportacao.md](docs/exportacao.md).

- Supabase: ver [docs/configuracao-supabase.md](docs/configuracao-supabase.md).
- Netlify: o `netlify.toml` já define o build e o redirecionamento SPA. Basta ligar o repositório e definir as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Defina também `VITE_APP_URL` com o endereço público, usado nas etiquetas QR e tags NFC.
- Leitura de códigos, etiquetas e NFC: ver [docs/leitura-e-etiquetas.md](docs/leitura-e-etiquetas.md).
- Notificações e push (agendamento, chaves VAPID, Edge Function): ver [docs/notificacoes.md](docs/notificacoes.md).

## Estrutura

- `src/components/ui`: componentes base (botões, campos, tabelas, etiquetas de estado, logótipo).
- `src/index.css`: tema (cores e tipografia), num único sítio.
- `src/app`: layout e navegação por papel.
- `src/auth`: sessão, perfil e proteção de rotas.
- `src/pages`: ecrãs.
- `supabase/migrations`: migrações SQL, por ordem.
- `supabase/tests`: testes SQL das regras de acesso.
- `supabase/scripts`: scripts de manutenção (primeiro administrador).
- `e2e`: testes de ponta a ponta.

## Notas
- A aplicação precisa de internet e não funciona offline. O service worker só trata das notificações push.
