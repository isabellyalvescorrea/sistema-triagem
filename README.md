# Radar de Freelas

Triagem pessoal de oportunidades freelance: varre páginas públicas de plataformas nacionais, usa IA para julgar cada demanda pelo significado e notifica no celular só o que vale uma proposta.

A especificação completa, com regras, arquitetura e fases, está em [`CLAUDE.md`](./CLAUDE.md).

## Rodando localmente

Requer Node 22 (`nvm use` lê o `.nvmrc`).

```bash
npm install
cp .env.example .env.local   # preencha localmente; nunca faça commit deste arquivo
npm run gerar-segredo-sessao # copie a linha SESSION_SECRET=... para o .env.local
npm run gerar-hash-pin       # copie a linha PIN_HASH=... para o .env.local
npm run dev                  # http://localhost:3000
```

## Banco de dados (Supabase)

1. Crie um projeto no [Supabase](https://supabase.com/dashboard) na região **South America (São Paulo)**.
2. Aplique as migrations de `supabase/migrations/`, **em ordem**:
   - **Pelo painel:** em *SQL Editor*, cole e rode cada arquivo, do mais antigo para o mais novo (o nome começa com a data).
   - **Ou pela CLI:** `npx supabase login`, `npx supabase link --project-ref <ref-do-projeto>` e `npx supabase db push`.
3. Em *Project Settings → API Keys*, copie para o `.env.local`:
   - a URL do projeto em `SUPABASE_URL`;
   - a **chave secreta** (`sb_secret_...`) ou a chave legada `service_role` em `SUPABASE_SERVICE_ROLE_KEY`. Nunca use a chave publicável/anon.
4. Rode `npm run verificar-banco`. Ele confere tabelas, dados iniciais e funções sem imprimir nenhuma chave.

Todas as tabelas têm RLS ativado e nenhuma política: só o servidor, com a chave secreta, acessa os dados.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run lint` | ESLint (inclui a trava que impede `core/` de importar Next.js/React) |
| `npm run typecheck` | Gera os tipos de rota do Next e roda o TypeScript em modo estrito |
| `npm test` | Testes com Vitest |
| `npm run verificar` | Lint, tipos e testes em sequência |
| `npm run gerar-hash-pin` | Pede o PIN sem mostrar na tela e imprime a linha `PIN_HASH=...` |
| `npm run gerar-segredo-sessao` | Imprime um `SESSION_SECRET` aleatório |
| `npm run varredura -- --origem=manual` | Roda uma varredura agora (coleta, deduplica, pré-filtra, detalha e salva como pendente de análise) |
| `npm run varredura -- --origem=manual --simular` | Coleta de verdade, mas não grava nada no banco: mostra o que seria salvo |
| `npm run varredura -- --origem=manual --so-analise` | Não coleta: só envia os pendentes para a IA |
| `npm run avaliar-ia` | Envia os 10 casos manuais ao Gemini e compara o veredito com o esperado (usa 1 ou 2 requisições da cota) |
| `npm run verificar-banco` | Confere se o Supabase do `.env.local` está pronto (tabelas, dados iniciais, funções) |
