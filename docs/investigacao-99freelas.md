# Investigação da fonte 99Freelas (fase 4)

Data: 28/09/2026. Fizemos 12 requisições no total, com 3 a 4 segundos de intervalo e User-Agent identificado (`RadarDeFreelas/0.1`). Sem login.
As amostras de HTML estão em `src/modalidades/freelancer/fontes/__fixtures__/99freelas/`.

## Resumo

| Pergunta | Resposta |
|---|---|
| HTML renderizado no servidor? | **Sim.** Listagem e detalhe chegam completos no HTML. Não precisa de Playwright: `fetch` + `cheerio` bastam. |
| Proteção anti-robô? | O site fica atrás do **Cloudflare** (`server: cloudflare`), mas nenhuma requisição foi desafiada: todas voltaram 200 em 0,2 a 0,6 s. Não há captcha nem desafio JS nas páginas públicas. |
| `robots.txt` | Permite `/projects` e `/project/*`. Bloqueia apenas `/freelancer-premium/`, `/termos/`, `/privacidade/`, `/faq/` e `/password/redefine`. |
| Volume | Cerca de **13 projetos novos por hora**, somando todas as categorias. Na categoria Web, ~10 projetos a cada 4 horas. |

## URLs

- Listagem: `https://www.99freelas.com.br/projects?order=mais-recentes&categoria=<slug>&page=<n>`
  - `order=mais-recentes` ordena por data de publicação, da mais nova para a mais antiga (confirmado no filtro que o próprio site devolve).
  - Sem `categoria`, lista todas as categorias.
  - São 10 projetos por página.
- Detalhe: `https://www.99freelas.com.br/project/<slug>-<id>`. O `?fs=t` dos links da listagem é opcional.

## Categorias

| id | slug | Nome | Varrer? |
|---|---|---|---|
| 2 | `web-mobile-e-software` | Web, Mobile & Software | **Sim** (tem "Desenvolvimento Web", "Outra - Web, Mobile & Software") |
| 1 | `design-e-criacao` | Design & Criação | **Sim** (leigos pedem site junto com identidade visual) |
| 4 | `vendas-e-marketing` | Vendas & Marketing | **Sim** ("Marketing Digital" e "Outra - Vendas & Marketing" trazem pedidos de página de vendas e captura) |
| 13 | `educacao-e-consultoria` | Educação & Consultoria | Opcional |
| 3, 5–9, 11, 12 | escrita, fotografia, engenharia, tradução etc. | — | Não |

**Sobre "Outros":** o 99Freelas não tem uma categoria "Outros" separada. Cada categoria tem a sua subcategoria "Outra - <Categoria>", então varrer as três categorias acima já inclui os "Outra" delas.

## Campos disponíveis

### Na listagem (`li.result-item`)

| Campo | Onde | Mapeia para |
|---|---|---|
| id | atributo `data-id` | `idExterno` |
| título | `h1.title a` (e `data-nome`) | `titulo` |
| link | `h1.title a[href]` | `url` |
| subcategoria | 1º trecho de `p.information`, antes do primeiro `\|` | `categoria` |
| nível de experiência | 2º trecho de `p.information` | (contexto para a IA) |
| publicado em | `b.datetime[cp-datetime]` (timestamp em ms, UTC) | `publicadoEm` |
| propostas | `Propostas: <b>N</b>` | `numPropostas` |
| interessados | `Interessados: <b>N</b>` | (contexto para a IA) |
| descrição | `div.description[data-content]` (HTML com `<br/>`; nos exemplos veio completa, até 5.400 caracteres) | `descricao` |
| nota do cliente | `span.avaliacoes-star[data-score]` (0 a 5) | `cliente.avaliacao` |
| nº de avaliações | `span.avaliacoes-text`: "(N avaliações)" ou "(Sem feedback)" | `cliente.contratacoes` (aproximação) |
| destaque / urgente | classes do `li` e ícones em `.flags` | (contexto para a IA) |

### Só no detalhe (tabela "Informações adicionais": `th` → `td`)

| Campo | Exemplo | Mapeia para |
|---|---|---|
| Orçamento | "Aberto" | `orcamentoTexto` (e `orcamentoMin`/`orcamentoMax` quando vier faixa em R$) |
| Valor Mínimo | "R$ 50,00" | **não** é orçamento do cliente, é o lance mínimo da plataforma; ignorar |
| Categoria / Subcategoria | "Web, Mobile & Software" / "Desenvolvimento Web" | `categoria` |
| Propostas / Interessados | "45" / "58" | confirma a listagem |
| Descrição completa | `.project-description` | `descricao` (fonte oficial) |

### Não disponível publicamente

- **Pagamento verificado:** não aparece para visitantes.
- **Projetos publicados e contratações do cliente:** o bloco "Informações do Cliente" vem vazio sem login. O perfil público (`/user/<slug>`) mostra "Projetos concluídos" e "Recomendações", mas o nome do cliente costuma vir oculto na listagem (sem link para o perfil) e isso custaria uma requisição a mais por projeto. **Recomendação:** não abrir o perfil; usar a nota e o número de avaliações da listagem.

## Estratégia proposta para o adapter (fase 5)

1. `listar()`: para cada categoria (`web-mobile-e-software`, `design-e-criacao`, `vendas-e-marketing`), abrir a página 1 em `order=mais-recentes`. Seguir para a página seguinte só enquanto o item mais antigo da página ainda estiver dentro de `idadeMaxHoras`, com teto de 5 páginas por categoria. Em regime normal, varredura por hora, isso dá **3 requisições por varredura**.
2. Remover duplicatas entre categorias pelo `data-id`.
3. O pré-filtro (idade e nº de propostas) usa só os dados da listagem, sem requisição extra.
4. `detalhar()`: abrir o detalhe só dos aprovados no pré-filtro, para pegar orçamento e descrição oficial, com 2 a 5 segundos entre requisições.
5. Parser de orçamento: "Aberto" e "A combinar" são neutros (não reduzem a nota nem geram alerta); faixas "R$ X - R$ Y" e "Até R$ Y" viram min/max em reais. Nesta investigação só apareceu "Aberto". Os outros formatos serão tratados de forma tolerante e registrados no log quando surgirem.
6. Todos os seletores ficam no topo de `fontes/99freelas.ts`.

## Decisões da usuária (aprovação da fase 4)

- Categorias: as três recomendadas (Web, Mobile & Software; Design & Criação; Vendas & Marketing).
- Sinais do cliente: nota e nº de avaliações da listagem.
- Concorrência: nº de interessados entra junto com o nº de propostas.
- Orçamento "Aberto": neutro na nota, sem alerta.
