# Investigação da fonte Workana (fase 10)

Data: 30/09/2026. Foram 7 requisições no total, com 4 segundos de intervalo, User-Agent identificado (`RadarDeFreelas/1.0`) e sem login.
- 4 requisições partiram do ambiente de desenvolvimento.
- 3 partiram do próprio GitHub Actions, que é onde a varredura roda de verdade, num workflow temporário de diagnóstico.

## Resumo

| Pergunta | Resposta |
|---|---|
| `robots.txt` | Permite a listagem `/jobs` e os projetos. Bloqueia só `/api/`, login, cadastro e links com `?ag=1`. |
| HTML renderizado no servidor? | **Não foi possível verificar.** Nenhuma página de conteúdo chegou a ser entregue. |
| Proteção anti-robô? | **Sim, bloqueio total.** Todas as páginas de conteúdo respondem **HTTP 403** com `cf-mitigated: challenge` e a página "Just a moment..." do Cloudflare. O desafio exige executar JavaScript num navegador. |
| Onde bloqueia | Listagem geral (`/pt/jobs?language=pt`), listagem por categoria (`&category=it-programming`), feed (`/jobs/rss`) e até o `sitemap_index.xml` que o próprio `robots.txt` indica. Só o `robots.txt` responde 200. |
| Vale no ambiente real? | **Sim.** O mesmo resultado se repetiu a partir do GitHub Actions (403 com desafio em 0,06 a 0,1 s, antes de qualquer conteúdo). |
| Campos, categorias e volume | Não levantados: nenhuma página de projetos foi entregue. |

## Por que não implementar um coletor

Passar pelo desafio exigiria um navegador automatizado (Playwright) resolvendo o JavaScript do Cloudflare, ou disfarçar o robô de navegador comum. As duas saídas contrariam o espírito da regra 3 do projeto (coleta respeitosa, User-Agent honesto): o desafio é a forma que a Workana tem de dizer que não quer acesso automatizado a essas páginas. Além disso, seriam frágeis, já que o Cloudflare muda os critérios sem aviso, e pesadas para o Actions (navegador em toda varredura).

## Alternativas

1. **Seguir sem a Workana (recomendado agora).** Passar à fase 11: GetNinjas, Trampos.co e BRFreelas, com o mesmo relatório para cada uma.
2. **Alertas oficiais da Workana por e-mail (possível no futuro).** A própria Workana envia e-mails com projetos novos das categorias escolhidas. O Radar poderia ler esses e-mails e mandar os projetos para a mesma triagem com IA.
   - Precisaria de uma caixa de entrada que o worker consiga ler: um endereço dedicado com encaminhamento e acesso por IMAP ou API.
   - É um desenho novo, fora do escopo da fase 10, que depende de aprovação.
3. **Continuar olhando a Workana manualmente**, sem integração.

## Limpeza

- O workflow de diagnóstico ficou só no branch `diag/workana`, fora do `main`, e roda apenas num push a esse branch.
- O branch pode ser apagado pelo GitHub em Branches → `diag/workana` → ícone da lixeira.
