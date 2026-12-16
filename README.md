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
| `npm run build` | Build de produção para `dist/` |
| `npm run vapid:gerar` | Gera as chaves VAPID das notificações push |

## Configuração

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
