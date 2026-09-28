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
