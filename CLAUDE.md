# Radar de Freelas — Especificação do Projeto

Sistema pessoal de triagem de oportunidades freelance. Ele varre plataformas nacionais, usa IA (Gemini, plano gratuito) para julgar cada demanda pelo **significado** e não por palavras-chave, e notifica a usuária no celular (Web Push, estilo WhatsApp) apenas com as demandas que valem uma proposta.

**Quem usa:** uma única pessoa, desenvolvedora web focada em landing pages e sites. Ela mesma escreve e envia as propostas. O sistema **nunca** envia nada às plataformas.

**Restrição central:** custo zero. Tudo roda nos planos gratuitos de Vercel, Supabase, GitHub Actions (repositório privado) e Gemini.

---

## 1. Regras invioláveis

1. **Nunca usar login nas plataformas.** O coletor lê apenas páginas públicas, como qualquer visitante. As credenciais da usuária nunca entram no sistema.
2. **Nunca automatizar envio de propostas** nem qualquer interação com as plataformas além da leitura.
3. **Coleta respeitosa:** no máximo uma varredura por hora, com intervalo de 2 a 5 segundos entre requisições e um User-Agent honesto. A página de detalhe só é aberta para projetos que passaram no pré-filtro.
4. **Nenhum segredo no código.** Chaves só em `.env.local` (no `.gitignore` desde o primeiro commit), nos Secrets do GitHub e nas variáveis de ambiente da Vercel. Nunca pedir à usuária que cole chaves no chat.
5. **Economia de IA é requisito de arquitetura:** deduplicação antes de tudo, análise sempre em lote e contador diário de uso.
6. **Fuso horário único:** `America/Sao_Paulo` em toda exibição e toda regra de horário.
7. **Construir por fases (seção 15)**, validando cada fase com a usuária antes de seguir. Cada fase aprovada vira um PR mesclado no `main`.

---

## 2. Stack

| Camada | Tecnologia |
|---|---|
| Painel + API | Next.js (App Router) + TypeScript + Tailwind CSS, deploy na Vercel (Hobby) |
| Banco | Supabase (Postgres, região São Paulo), com RLS ativado em todas as tabelas |
| Varredura agendada | GitHub Actions (cron + `workflow_dispatch`), script Node 22 executado com `tsx` |
| Coleta | `fetch` + `cheerio`. Usar Playwright **somente** se uma plataforma exigir renderização JS, e com cache do navegador no Actions |
| IA | Gemini via SDK oficial `@google/genai`, com saída estruturada (JSON schema). Nome do modelo em `GEMINI_MODEL`, nunca fixo no código |
| Notificações | Web Push (biblioteca `web-push` + chaves VAPID) + PWA (manifest + service worker) |
| Validação | `zod` em toda fronteira (dados coletados, respostas da IA, rotas de API) |

---

## 3. Estrutura de pastas

O projeto é organizado por **modalidade**. Hoje só existe `freelancer`. CLT e estágio entrarão depois como novas pastas, sem alterar `core/`.

```
/
├─ CLAUDE.md
├─ .github/workflows/varredura.yml
├─ scripts/
│  └─ varredura.ts              # ponto de entrada do worker (Actions)
├─ supabase/
│  └─ migrations/               # SQL versionado
├─ public/
│  ├─ manifest.webmanifest
│  ├─ sw.js                     # service worker (push + clique na notificação)
│  └─ icons/
└─ src/
   ├─ app/                      # Next.js: páginas e rotas de API
   │  ├─ (painel)/              # rotas protegidas
   │  ├─ entrar/                # tela do PIN
   │  └─ api/
   ├─ components/
   ├─ core/                     # NÃO importa nada de Next.js (roda também no worker)
   │  ├─ pipeline.ts            # orquestra: coletar → deduplicar → pré-filtrar → analisar → notificar
   │  ├─ ia/                    # cliente Gemini, montagem de lotes, contador de cota
   │  ├─ db/                    # cliente Supabase (service role) e repositórios
   │  ├─ push/                  # envio Web Push
   │  ├─ tipos.ts               # interfaces compartilhadas (seção 4)
   │  └─ config.ts              # leitura de configurações do banco
   └─ modalidades/
      ├─ index.ts               # registro de modalidades ativas
      └─ freelancer/
         ├─ perfil.ts           # critério, exemplos e pesos da nota
         └─ fontes/
            ├─ 99freelas.ts
            └─ workana.ts
```

O menu do painel é gerado a partir de `modalidades/index.ts`. Adicionar uma modalidade significa criar a pasta e registrá-la ali.

---

## 4. Contratos centrais (`src/core/tipos.ts`)

```ts
export type ModalidadeId = 'freelancer'; // futuramente: | 'clt' | 'estagio'

export interface OportunidadeBruta {
  fonte: string;              // 'workana' | '99freelas' | ...
  idExterno: string;          // id do projeto na plataforma
  url: string;
  titulo: string;
  descricao: string;          // completa, após abrir o detalhe
  categoria?: string;
  orcamentoTexto?: string;    // como aparece na plataforma
  orcamentoMin?: number;      // em reais, quando der para extrair
  orcamentoMax?: number;
  publicadoEm?: Date;
  numPropostas?: number;
  numInteressados?: number;   // quem demonstrou interesse e ainda pode enviar proposta
  cliente?: {
    pagamentoVerificado?: boolean;
    avaliacao?: number;         // nota de 0 a 5
    numAvaliacoes?: number;     // quantas avaliações a nota resume
    projetosPublicados?: number;
    contratacoes?: number;
  };
}

export interface FonteAdapter {
  id: string;
  nome: string;
  modalidade: ModalidadeId;
  /** Lista projetos recentes das páginas públicas (sem abrir detalhes). */
  listar(): Promise<OportunidadeBruta[]>;
  /** Completa um projeto abrindo sua página pública de detalhe. */
  detalhar(parcial: OportunidadeBruta): Promise<OportunidadeBruta>;
}

export interface PerfilModalidade {
  modalidade: ModalidadeId;
  criterio: string;                         // regra de negócio em linguagem natural
  exemplos: { texto: string; veredito: 'encaixa' | 'talvez' | 'nao_encaixa'; motivo: string }[];
  pesos: Record<string, number>;
  fatoresNota: Record<string, { nome: string; regra: string }>; // como pontuar cada fator
}

export interface AnaliseIA {
  idExterno: string;
  veredito: 'encaixa' | 'talvez' | 'nao_encaixa';
  nota: number;                 // 0 a 100
  motivo: string;               // uma frase, em português
  escopoResumido: string;       // o que o cliente quer, em até 20 palavras
  complexidade: 'simples' | 'media' | 'alta';
  casePortfolio: string | null; // slug do case mais próximo, se houver
  alertas: string[];            // ex.: "orçamento abaixo da referência", "escopo vago"
}
```

---

## 5. Banco de dados (Supabase)

Todas as tabelas com RLS **ativado e sem políticas públicas**. O acesso é feito somente pelo servidor (rotas de API e worker) com a `service_role`. O navegador nunca fala direto com o Supabase.

- **oportunidades:** `id` (uuid), `modalidade`, `fonte`, `id_externo`, `url`, `titulo`, `descricao`, `categoria`, `orcamento_texto`, `orcamento_min`, `orcamento_max`, `publicado_em`, `num_propostas`, `cliente` (jsonb), `veredito`, `nota`, `motivo`, `escopo_resumido`, `complexidade`, `case_portfolio`, `alertas` (text[]), `status` (`nova` | `vista` | `proposta_enviada` | `descartada` | `pendente_analise`), `notificada` (bool), `criado_em`, `analisado_em`. Chave única em `(fonte, id_externo)`.
- **feedback:** `id`, `oportunidade_id`, `tipo` (`servia` | `nao_servia`), `criado_em`. Os casos com feedback viram exemplos no prompt (seção 7).
- **propostas:** `id`, `oportunidade_id`, `texto`, `criado_em`. Rascunhos gerados sob demanda.
- **varreduras:** `id`, `origem` (`agendada` | `manual`), `inicio`, `fim`, `status`, `coletadas`, `novas`, `analisadas`, `notificadas`, `requisicoes_ia`, `erro`, `duracao_seg`.
- **fontes_saude:** `fonte`, `ultimo_sucesso`, `falhas_consecutivas`, `ultimo_erro`, `ativa` (bool).
- **uso_ia:** `dia` (date), `requisicoes`.
- **push_inscricoes:** `endpoint` (único), `p256dh`, `auth`, `criado_em`.
- **tentativas_acesso:** `ip_hash`, `tentativas`, `bloqueado_ate`.
- **configuracoes:** linha única (jsonb) com os valores da seção 9.
- **portfolio:** `slug`, `nome`, `url`, `nicho`, `tipo`, `complexidade`, `destaques`, `ativo`. Carregar com os dados da seção 8 e permitir edição pelo painel.

**Retenção:** apagar oportunidades com mais de 60 dias, exceto as com `status = proposta_enviada`. Isso mantém o banco dentro do plano gratuito.

---

## 6. Pipeline de varredura (`src/core/pipeline.ts`)

1. **Registrar** a varredura em `varreduras`.
2. **Listar:** chamar `listar()` de cada fonte ativa. A falha de uma fonte não derruba as outras; ela atualiza `fontes_saude` e o pipeline segue.
3. **Deduplicar:** descartar tudo cujo `(fonte, id_externo)` já exista no banco. **Projeto já visto nunca volta para a IA.** Com várias fontes ativas, detectar também o **mesmo projeto publicado em plataformas diferentes**, por semelhança de título e descrição (texto normalizado, sem acentos e pontuação, comparado por similaridade de trechos). A cópia não vai para a IA: fica vinculada à oportunidade original, e o painel mostra as plataformas onde o projeto aparece.
4. **Pré-filtrar (sem IA, sem olhar palavras):** descartar apenas por critérios objetivos, ou seja, publicado há mais de `idadeMaxHoras` ou com mais de `maxPropostas` propostas. Nenhuma decisão baseada no conteúdo do texto acontece aqui.
5. **Detalhar:** abrir a página pública só dos que sobraram, respeitando o intervalo entre requisições.
6. **Analisar em lote:** agrupar de 20 a 25 projetos por requisição ao Gemini, com o prompt da seção 7 e o JSON schema de `AnaliseIA[]`. Validar a resposta com `zod` e reenviar só os itens inválidos uma vez.
7. **Controle de cota:** antes de cada requisição, conferir `uso_ia` contra `limiteDiarioIA`. Se estourar, ou se o Gemini responder 429, marcar os itens restantes como `pendente_analise`. Eles entram primeiro no próximo lote.
8. **Salvar** todas as análises, inclusive as `nao_encaixa`, que alimentam a aba Descartadas.
9. **Notificar** (seção 10) as oportunidades com `veredito = encaixa` e `nota >= notaMinimaNotificacao`.
10. **Fechar** a varredura com as métricas e atualizar `fontes_saude`.

**Alerta de saúde:** quando uma fonte chegar a 3 falhas consecutivas, enviar um push "⚠️ [Fonte] parou de responder". Enviar também quando o consumo estimado do Actions passar de 80% da cota mensal.

---

## 7. Critério de triagem (prompt da modalidade freelancer)

O prompt é montado em `modalidades/freelancer/perfil.ts`, em português, com esta regra de negócio:

> Você faz a triagem de projetos freelance para uma desenvolvedora web especializada em landing pages e sites. Julgue pelo **significado do pedido**, nunca pela presença de palavras específicas. Clientes leigos raramente dizem "landing page": dizem "preciso de uma página pra divulgar meu curso", "quero estar na internet", "algo pra mostrar meus serviços e o pessoal me chamar no WhatsApp", "refazer meu site antigo".
>
> **ENCAIXA:** qualquer site de apresentação, divulgação ou venda que o cliente perceba como "um site pronto": landing pages, páginas de vendas, sites institucionais, one-pages, portfólios, páginas de captura, redesigns. Vale feito sob medida ou em WordPress, incluindo formulário de contato, blog simples, botão de WhatsApp e integrações prontas (Pixel, Google Analytics, ferramentas de e-mail marketing).
>
> **NÃO ENCAIXA:** qualquer pedido com login de usuários, área de membros, painel administrativo sob medida, e-commerce com gestão de estoque, sistema com banco de dados próprio, app mobile, manutenção contínua, suporte mensal, correção ou evolução de sistema existente, vagas de emprego (CLT/PJ fixo).
>
> **TALVEZ:** pedidos mistos (ex.: "site + manutenção opcional", "landing page que depois vai virar loja") ou escopo vago demais para julgar. Na dúvida entre "encaixa" e "não encaixa", use "talvez". Nunca descarte por falta de informação.

**Composição da nota (0 a 100):**

| Fator | Peso | Observação |
|---|---|---|
| Aderência ao perfil | 35 | quão claramente é um site do tipo que ela faz |
| Concorrência | 20 | menos propostas **e menos interessados** = mais pontos. Interessados indicam a concorrência que ainda vai chegar, então pesam junto com as propostas já enviadas |
| Recência | 15 | quanto mais novo, melhor |
| Clareza do escopo | 10 | pedido bem descrito fecha mais fácil |
| Sinais do cliente | 10 | pagamento verificado, histórico de contratações e avaliação. No 99Freelas só a **nota do cliente e o nº de avaliações** são públicos; usar esses dois |
| Orçamento | 10 | referência de R$ 250 para uma landing page. Abaixo disso, reduz pontos e gera o alerta "orçamento abaixo da referência", mas **nunca descarta**. "A combinar" e **"Aberto"** são neutros: não reduzem pontos nem geram alerta |

**Portfólio:** a IA recebe a lista da seção 8 e preenche `casePortfolio` com o case mais próximo, quando houver. Isso é **apenas uma sugestão** para a proposta. Ter ou não ter case parecido **não altera a nota nem o veredito**.

**Aprendizado:** incluir no prompt os exemplos fixos de `perfil.ts` e os 15 feedbacks mais recentes da tabela `feedback`, cada um com título, trecho da descrição e veredito correto.

---

## 8. Portfólio inicial

| slug | Nome | URL | Nicho | Tipo | Complexidade | Destaques |
|---|---|---|---|---|---|---|
| vaz-monteiro | Vaz & Monteiro Advocacia | https://vaz-monteiro-advocacia.vercel.app/ | Advocacia / serviços profissionais | Site institucional one-page | Média | Áreas de atuação, equipe, processo, FAQ, formulário que gera mensagem pronta no WhatsApp |
| talkwise | Talkwise English | https://talkwise-english.vercel.app | Educação / cursos online | Landing page de captação | Média | Next.js, formulário de aula experimental, metodologia em etapas, depoimentos, FAQ, SEO e Open Graph |
| elena-rostova | Dra. Elena Rostova Psicologia | https://dra-elena-rostova-psicologia.vercel.app/ | Saúde / profissionais liberais | Landing page enxuta | Simples | Foco em conversão direta via WhatsApp, imagens distintas para mobile e desktop |
| floreser | FloreSer | https://floreser-metodo.vercel.app/ | Consultoria / serviço premium | Página de vendas longa | Média-alta | Narrativa de vendas, método em fases, entregáveis, depoimentos em vídeo, CTA WhatsApp |

O portfólio ainda está crescendo. A tela de Configurações deve permitir adicionar, editar e desativar cases.

---

## 9. Configurações (editáveis no painel)

| Chave | Valor inicial |
|---|---|
| `diasVarredura` | segunda a sexta |
| `janelaHoraria` | 08:00 às 22:00 (America/Sao_Paulo) |
| `idadeMaxHoras` | 24 |
| `maxPropostas` | 20 |
| `notaMinimaNotificacao` | 70 |
| `orcamentoReferencia` | 250 |
| `limiteDiarioIA` | definir após consultar os limites atuais do modelo no Google AI Studio, com margem de segurança de 20% |
| `tamanhoLote` | 20 |
| `cooldownManualMin` | 10 |

---

## 10. Notificações (Web Push + PWA)

- O **manifest** traz nome "Radar de Freelas", ícones 192/512 (incluindo maskable), `display: standalone` e cores do tema.
- O **service worker** (`public/sw.js`) recebe o push e mostra a notificação. O clique abre `/oportunidades/[id]`.
- **Formato:** título `⭐ 86 · Landing page para clínica odontológica`, corpo `99Freelas · 3 propostas · há 40 min · R$ 400–800`.
- **Agrupamento:** se uma varredura trouxer mais de 3 notificáveis, enviar uma única notificação ("5 novas oportunidades, melhor nota 91") que abre a lista.
- Inscrições inválidas (HTTP 404/410) são removidas de `push_inscricoes`.
- **Guia de primeiro acesso no painel** para Android/Samsung, em 3 passos: instalar o app pelo navegador, permitir notificações, e em Configurações → Aplicativos → Radar de Freelas → Bateria, marcar "Sem restrições". Incluir um botão "Enviar notificação de teste".

---

## 11. Segurança

- **Middleware** protegendo todas as rotas, exceto `/entrar`, `manifest.webmanifest`, `sw.js` e `icons/`.
- **PIN:** a variável `PIN_HASH` guarda o hash (bcrypt) do PIN. Nunca guardar o PIN em texto puro. Incluir o script `npm run gerar-hash-pin` para a usuária gerar o hash localmente.
- **Sessão:** cookie `httpOnly`, `secure`, `sameSite=strict`, assinado com HMAC (`SESSION_SECRET`) e válido por 30 dias.
- **Força bruta:** após 5 tentativas erradas, bloquear por 15 minutos (tabela `tentativas_acesso`, com IP em hash).
- **Rotas de API:** todas exigem sessão válida. `POST /api/varredura` também respeita `cooldownManualMin`.
- **Invisível para buscadores:** `robots.txt` com `Disallow: /` e cabeçalho `X-Robots-Tag: noindex`.
- **Cabeçalhos:** CSP restritiva, `X-Frame-Options: DENY` e `Referrer-Policy: same-origin`.
- **Token do GitHub:** fine-grained, restrito a este repositório, com permissão somente de Actions (leitura e escrita).

---

## 12. Telas do painel

Visual limpo e funcional, mobile-first (validar em 375px), com tema claro e escuro, contraste WCAG AA, alvos de toque de pelo menos 44px e estados de hover, foco, carregamento e vazio em todos os elementos interativos. Menu em barra inferior no celular e lateral no desktop, gerado a partir das modalidades registradas.

1. **Painel geral:** oportunidades novas de hoje, melhor nota do dia, horário da última varredura e da próxima, e o botão **"Fazer varredura"**. O botão mostra o progresso (consultando `varreduras`) e, durante o cooldown, informa quando volta a ficar disponível. Abaixo, as 5 melhores oportunidades abertas.
2. **Oportunidades:** lista em cards com nota (cor por faixa), título, escopo resumido, fonte, tempo desde a publicação, nº de propostas, orçamento e alertas. Filtros por status, veredito ("encaixa" / "talvez") e fonte, com ordenação por nota ou recência.
3. **Detalhe da oportunidade:** descrição completa, motivo da nota, sinais do cliente, case sugerido do portfólio (se houver) e as ações:
   - **Abrir na plataforma** (link externo)
   - **Gerar proposta:** chama `POST /api/propostas`, que usa o Gemini direto do servidor e conta na cota. O rascunho usa o escopo do cliente, cita o case sugerido quando existir e evita tom genérico. Ele aparece editável, com o botão "Copiar".
   - **Marcar status:** vista, proposta enviada ou descartada.
   - **Feedback:** "Isso servia" / "Não servia".
4. **Descartadas:** projetos com `nao_encaixa`, cada um com o motivo, e o botão "Isso servia" para corrigir a IA.
5. **Fontes:** saúde de cada plataforma (último sucesso, falhas), histórico das últimas varreduras, uso de IA no dia e consumo estimado de minutos do Actions no mês (soma de `duracao_seg`, arredondada para cima por execução) contra a cota de 2.000 minutos.
6. **Configurações:** valores da seção 9, gestão do portfólio, gestão de notificações (ativar e testar) e o guia de instalação.

---

## 13. Agendamento (`.github/workflows/varredura.yml`)

O cron do GitHub é em UTC. O horário de Brasília é UTC−3, então a janela das 8h às 22h de segunda a sexta fica:

```yaml
on:
  schedule:
    - cron: '0 11-23 * * 1-5'   # 08h às 20h (BRT), seg a sex
    - cron: '0 0-1 * * 2-6'     # 21h e 22h (BRT), seg a sex
  workflow_dispatch:
    inputs:
      origem:
        default: manual

concurrency:
  group: varredura
  cancel-in-progress: false
```

- O script também confere o horário em `America/Sao_Paulo` e encerra sem fazer nada se uma execução agendada cair fora da janela. As execuções manuais rodam em qualquer horário.
- Usar cache do `npm` (e do Playwright, se for usado) para manter cada execução em 2 a 3 minutos.
- O botão manual chama `POST /api/varredura`, que dispara o `workflow_dispatch` pela API REST do GitHub com o `GH_TOKEN`.

---

## 14. Variáveis de ambiente

| Variável | Onde |
|---|---|
| `GEMINI_API_KEY` | Vercel + GitHub Secrets |
| `GEMINI_MODEL` | Vercel + GitHub Secrets |
| `GEMINI_MODEL_RESERVA` | Vercel + GitHub Secrets (opcional: usado quando o principal está sobrecarregado) |
| `SUPABASE_URL` | Vercel + GitHub Secrets |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel + GitHub Secrets |
| `VAPID_PUBLIC_KEY` | Vercel + GitHub Secrets (também exposta ao cliente como `NEXT_PUBLIC_VAPID_PUBLIC_KEY`) |
| `VAPID_PRIVATE_KEY` | Vercel + GitHub Secrets |
| `VAPID_SUBJECT` | Vercel + GitHub Secrets (`mailto:` da usuária) |
| `PIN_HASH` | Vercel |
| `SESSION_SECRET` | Vercel |
| `GH_TOKEN` | Vercel |
| `GH_REPO` | Vercel (`usuario/repositorio`) |

Manter um `.env.example` com todas as chaves e valores vazios.

---

## 15. Ordem de construção

Ao fim de cada fase, mostrar à usuária o que foi feito, como testar e o que ela precisa fazer manualmente, se houver algo.

1. **Fundação:** repositório **privado** no GitHub (`gh repo create --private`), Next.js + TypeScript + Tailwind, `.gitignore` com `.env*`, `.env.example`, estrutura de pastas da seção 3.
2. **Segurança:** tela do PIN, middleware, sessão, bloqueio por tentativas, `robots.txt` e cabeçalhos.
3. **Banco:** migrations da seção 5, RLS e seed do portfólio e das configurações.
4. **Investigação da primeira fonte (99Freelas):** antes de escrever o adapter, inspecionar as páginas públicas de listagem e de detalhe e **relatar à usuária** se o HTML vem renderizado no servidor ou depende de JS, se há proteção anti-robô, quais campos estão disponíveis (propostas, orçamento, data, sinais do cliente) e quais categorias varrer. Incluir as categorias de Design, Marketing e Outros, onde clientes leigos costumam publicar pedidos de site.
5. **Adapter 99Freelas + pipeline** até a etapa de deduplicação, com testes usando HTML salvo em `__fixtures__`.
6. **Triagem com IA:** prompt, lotes, schema, controle de cota e testes com 10 exemplos manuais (encaixa, talvez e não encaixa, incluindo pedidos que não usam o termo "landing page").
7. **Painel:** as seis telas da seção 12.
8. **PWA + Web Push:** manifest, service worker, inscrição, notificação de teste e guia Samsung.
9. **GitHub Actions:** workflow, secrets, cron e botão manual ponta a ponta.
10. **Investigação da Workana:** mesma investigação da fase 4. Resultado em `docs/investigacao-workana.md`: todas as páginas de conteúdo respondem 403 com desafio anti-robô do Cloudflare, também a partir do GitHub Actions. **Não se contorna o desafio** (nada de navegador automatizado nem disfarce de robô). A integração vai pelos alertas oficiais por e-mail, na fase 13.
11. **Investigação de novas fontes (GetNinjas, Trampos.co e BRFreelas):** o mesmo relatório da fase 4 para cada uma, em `docs/investigacao-fontes-fase11.md`. **Só implementar as viáveis**, com aprovação da usuária. Resultado:
    - GetNinjas: inviável (pedidos só na área logada e pagos com créditos).
    - Trampos.co: viável, mas quase só vagas CLT; fica para a modalidade CLT.
    - BRFreelas: é uma agência, não um quadro de projetos.
12. **Saúde e aprendizado:** alertas de fonte, consumo do Actions, aba Descartadas e feedback no prompt.
13. **Workana via alertas por e-mail (última fase):**
    - A usuária ativa os alertas de projetos novos na Workana, que chegam a uma caixa de e-mail dedicada ao Radar.
    - O worker lê essa caixa a cada varredura (credenciais só nos Secrets), extrai os projetos e os manda para a mesma triagem.
    - Nenhuma requisição à Workana, nenhum login nela.
    - Antes de codar, investigar o formato real dos e-mails.
    - Inclui a **deduplicação entre plataformas** (seção 6, etapa 3), porque passa a haver duas fontes ativas.
14. **Futuro (não fazer agora):** Freelancer.com via API oficial, modalidades CLT (Trampos.co é candidata) e estágio.

---

## 16. Padrões de código

- TypeScript `strict`, sem `any`.
- Funções pequenas, nomes em português no domínio (`oportunidade`, `varredura`) e inglês apenas em termos técnicos consagrados.
- Toda falha de rede ou de parsing é registrada com contexto (fonte, URL, etapa) e nunca interrompe as outras fontes.
- Seletores de HTML de cada plataforma ficam isolados no topo do respectivo adapter, para facilitar ajustes quando o site mudar.
- Testes com Vitest para: pré-filtro, montagem de lotes, validação da resposta da IA, parsing de cada adapter (com fixtures) e cálculo da janela horária.

---

## 17. Notas de implementação

- **Node 22 LTS** (e não Node 20): o Node 20 chegou ao fim do suporte em abril de 2026 e o Vitest atual exige Node 22.12 ou superior. Vale para o worker no Actions e para a Vercel. Versão fixada em `.nvmrc` e em `engines`.
- O Next.js 16 muda algumas APIs em relação às versões anteriores: consultar `node_modules/next/dist/docs/` antes de escrever código de framework (ver `AGENTS.md`).
- `src/core/` e `src/modalidades/` não podem importar `next` nem `react`. O ESLint bloqueia isso.
- **Proxy, não middleware:** no Next.js 16 o arquivo se chama `src/proxy.ts` (runtime Node.js). Ele gera o nonce da CSP e barra quem não tem sessão. Páginas, Server Functions e rotas de API repetem a checagem (`exigirSessao()` / `respostaSemSessao()` em `src/seguranca/servidor.ts`).
- **Renderização sempre dinâmica:** a CSP usa nonce por requisição, então o layout raiz chama `connection()`. As páginas `not-found` e `global-error` são próprias porque as padrão do Next usam `<style>` inline, que a CSP bloqueia.
- **PIN:** de 6 a 12 números. `npm run gerar-hash-pin` entrega o `PIN_HASH` em base64, porque o `$` do hash bcrypt seria expandido pelo carregador de `.env` do Next. O código também aceita o hash puro. Trocar o PIN ou o `SESSION_SECRET` encerra todas as sessões.
- **Tentativas de acesso:** ficam na tabela `tentativas_acesso`, que tem a coluna extra `ultima_falha_em` (erros com mais de 15 min deixam de contar). Em produção o banco é obrigatório: se ele falhar, o login é negado (falha fechada). Só em `next dev` sem Supabase configurado o bloqueio cai para a memória.
- **Banco:** migrations em `supabase/migrations/` (padrão de nome do Supabase CLI), aplicadas em ordem. O esquema é testado num Postgres real (PGlite) em `src/core/db/esquema.test.ts`: RLS em todas as tabelas, zero políticas, nenhum privilégio para `anon`/`authenticated`, restrições, funções e dados iniciais. Os valores de `configuracoes` na migration de dados iniciais precisam bater com `CONFIGURACOES_PADRAO`, e um teste confere isso.
- **Detalhes do esquema:** `portfolio.complexidade` usa `simples | media | media_alta | alta` e `portfolio.destaques` é `text[]`. `varreduras.status` usa `em_andamento | concluida | falhou | fora_da_janela`. Uma oportunidade fora de `pendente_analise` precisa ter veredito, nota e `analisado_em`.
- **Funções SQL:** `incrementar_uso_ia(dia, quantidade)` (contador atômico, com o dia em São Paulo) e `aplicar_retencao()` (60 dias, exceto `proposta_enviada`, e também limpa tentativas e contadores antigos). Só a `service_role` pode executá-las.
- **99Freelas (fase 4):** relatório em `docs/investigacao-99freelas.md`. Categorias varridas: `web-mobile-e-software`, `design-e-criacao` e `vendas-e-marketing` (as subcategorias "Outra" de cada uma entram junto). Os sinais do cliente são só a nota e o nº de avaliações da listagem, sem abrir o perfil. O orçamento "Aberto" é neutro, e o "Valor Mínimo" do detalhe é o lance mínimo da plataforma, não orçamento.
- **Coleta (fase 5):** `src/core/coleta/http.ts` aplica a regra 3 (User-Agent honesto, 2 a 5 s entre requisições, timeout de 20 s, uma nova tentativa só em 5xx ou erro de rede, nunca em 429/4xx). As fontes são registradas como `FabricaFonte` (em `core/coleta/fonte.ts`) e recebem o contexto da varredura. Tudo que sai de um adapter passa por `oportunidadeBrutaSchema` (zod).
- **Pipeline (fase 5):** `executarVarredura` roda: registrar → listar → deduplicar (também dentro da própria listagem) → pré-filtrar → detalhar → salvar como `pendente_analise`. No máximo 40 detalhes por varredura, dos mais recentes para os mais antigos; o resto volta na próxima. Se um detalhe falha, salva com os dados da listagem; se todos falham, a fonte conta como falha. O acesso ao banco passa pela interface `RepositorioVarredura` (implementação real em `core/db/varredura.ts`).
- **Worker:** `npm run varredura -- --origem=manual|agendada [--simular]`. Execuções agendadas fora da janela gravam uma varredura `fora_da_janela` e encerram.
- **Triagem com IA (fase 6):** `src/core/ia/`.
  - `prompt.ts` monta o prompt de sistema com: critério do perfil, regra de cada fator da nota (`perfil.fatoresNota`, com `{orcamentoReferencia}` e `{idadeMaxHoras}` preenchidos das configurações), portfólio ativo, exemplos fixos, os 15 feedbacks mais recentes e uma instrução para ignorar comandos escondidos no texto dos projetos.
  - Os projetos vão em JSON compacto, com a descrição cortada em 3.000 caracteres.
  - `schema.ts` tem o JSON schema (`responseJsonSchema`) e a validação zod.
  - `triagem.ts` faz os lotes: confere a cota antes de cada requisição, inclusive no reenvio, reenvia só os itens inválidos uma vez e para no 429 ou no limite diário.
  - `ajustes.ts` garante em código as regras de orçamento: "Aberto" é neutro, e orçamento conhecido abaixo da referência sempre gera alerta. Também confere que o case sugerido existe.
  - O pipeline analisa até 5 lotes por varredura, com os pendentes mais antigos primeiro. As análises viram `status = nova`.
  - Sem `GEMINI_API_KEY`/`GEMINI_MODEL`, a varredura só coleta. O modo `--simular` nunca usa IA.
- **Modelos (fase 6):** principal `GEMINI_MODEL=gemini-3.8-flash` (10/10 na avaliação). Ele alterna momentos de HTTP 503 ("high demand"), por isso o `modelo.ts` repete erros 5xx com espera de 5 s e 20 s e, se continuar indisponível, usa o `GEMINI_MODEL_RESERVA` opcional (`gemini-3.5-flash-lite`, 9/10 na avaliação, um pouco otimista em pedidos vagos). O 429 (cota) nunca troca de modelo nem é repetido.
- **Modelo de cada análise:** a coluna `oportunidades.modelo_ia` guarda o modelo que respondeu de fato (o `modelVersion` do Gemini): o principal ou o reserva. O painel mostra essa informação no detalhe da oportunidade. Migration `20260929150000_modelo_ia.sql`.
- **Limite diário de IA:** 40 requisições (valor conservador). A cota gratuita não é publicada na documentação, só no AI Studio da conta (aistudio.google.com/rate-limit). Ao confirmar o RPD, use no máximo 80% dele. Migration `20260929120000_limite_diario_ia.sql`.
- **Só análise:** `npm run varredura -- --origem=manual --so-analise` manda os pendentes para a IA sem abrir nenhuma página (não conta na regra de uma varredura por hora).
- **Avaliação da IA:** 10 casos manuais em `src/modalidades/freelancer/avaliacao.ts`. `npm run avaliar-ia` envia os 10 ao Gemini real e compara com o esperado (meta: pelo menos 8/10).
- **Segredo da sessão:** `npm run gerar-segredo-sessao` gera o `SESSION_SECRET` (mínimo de 32 caracteres).

@AGENTS.md
- **Tema (fase 7):** o **escuro é o padrão**, sem depender do tema do aparelho (sem `prefers-color-scheme`). O claro é opção manual em Configurações → Aparência, salva no cookie `radar-tema` (1 ano, por aparelho). O servidor lê o cookie e já envia `<html data-theme>` e o `theme-color` certos, sem piscar. Tokens em `src/app/globals.css` (`:root` = escuro, `:root[data-theme="light"]` = claro). As bordas de campos e opções usam `borda-controle` (3:1). `src/tema.test.ts` confere o contraste WCAG AA de todos os pares de tokens nos dois temas. `COR_FUNDO_TEMA` em `src/tema.ts` é a fonte do `theme_color`/`background_color` do manifest.
- **PWA + Web Push (fase 8):**
  - `public/manifest.webmanifest`: `theme_color`/`background_color` = `COR_FUNDO_TEMA.escuro` (um teste confere). Ícones em `public/icons/`: `icone-*` (any), `icone-maskable-*`, `icone-apple-180`, `selo-96` (monocromático, para a barra de status do Android). A arte-fonte é `icone.svg`.
  - `public/sw.js`: mostra a notificação, abre o `url` da mensagem no clique (só caminhos internos) e renova a inscrição em `pushsubscriptionchange`. Não faz cache. Servido com `Cache-Control: no-cache` (`next.config.ts`).
  - `src/core/push/`: `mensagens.ts` (formato da seção 10, agrupamento acima de 3, teste e alerta de fonte) e `envio.ts` (`web-push`, TTL de 6 h, urgência alta, remove inscrições 404/410). `lerAmbientePush()` aceita a chave pública em `VAPID_PUBLIC_KEY` ou `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. O painel recebe a chave pública do servidor, por isso não depende de rebuild.
  - Pipeline, etapa 9: notifica `encaixa` com nota ≥ `notaMinimaNotificacao`, `status = nova`, `notificada = false` e analisada nas últimas `idadeMaxHoras` (uma inscrição nova não recebe projetos antigos). Só marca `notificada` se ao menos um aparelho recebeu. Uma falha de push nunca derruba a varredura. O alerta "⚠️ [Fonte] parou de responder" sai uma vez, na 3ª falha seguida.
  - Rotas: `POST/DELETE /api/push/inscricao` e `POST /api/push/teste`. Tela: Configurações → Notificações (guia em 3 passos, ativar/desativar, teste). O Painel mostra um convite enquanto o aparelho não está inscrito (dispensável, lembrado em `localStorage`).
  - `npm run gerar-chaves-vapid` imprime um par novo; com `-- --gravar=mailto:...` preenche as linhas vazias do `.env.local`. Trocar as chaves invalida as inscrições (o painel reinscreve sozinho ao abrir Configurações).
  - Teste ponta a ponta: o Chromium do Playwright não tem o serviço de push do Google. O caminho do servidor foi validado com um serviço de push falso em HTTPS local (conteúdo decifrado com as chaves da inscrição, JWT VAPID conferido), e o service worker com `ServiceWorker.deliverPushMessage` do DevTools.
- **Produção (Vercel):** projeto `sistema-triagem`, endereço `https://sistema-triagem-two.vercel.app`, Node 22.x e funções em `gru1` (São Paulo, perto do Supabase). A Vercel Authentication vale só para os previews: a produção é protegida pelo PIN, e o login da Vercel na frente impediria instalar o PWA. Variáveis secretas são do tipo *Sensitive*. O `SESSION_SECRET` de produção é diferente do local.
- **GitHub Actions (fase 9):** `.github/workflows/varredura.yml`.
  - Crons da seção 13, `workflow_dispatch` com `origem` (manual/agendada) e `modo` (completa/so-analise), `concurrency` sem cancelar, timeout de 10 min e `permissions: contents: read`. As entradas chegam ao shell por variáveis de ambiente, nunca interpoladas no `run`.
  - O primeiro passo grava `RADAR_INICIO_JOB`. `src/core/actions.ts` faz a duração gravada em `varreduras.duracao_seg` contar o job inteiro (checkout e `npm ci`), como o GitHub cobra.
  - `src/core/agendamento.test.ts` lê os crons do workflow e confere, hora a hora numa semana, que eles caem exatamente na janela padrão (75 execuções por semana).
  - Secrets do repositório: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_MODEL_RESERVA`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Na Vercel, `GH_TOKEN` (fine-grained, só este repositório, Actions leitura e escrita) e `GH_REPO`.
  - Validar o workflow com `actionlint` antes de mudar.
  - O disparo manual (`src/servidor/github.ts`) declara `Content-Type: application/json`. Um 404 do GitHub nesse disparo quase sempre é token sem acesso ao repositório privado (fine-grained com *Repository access* em "Public repositories"), não workflow ausente.
  - **Não dá para validar o `GH_TOKEN` a partir deste ambiente de desenvolvimento:** o proxy injeta credenciais próprias nas chamadas à API do GitHub (até sem token a resposta é 200). O teste real é o botão em produção, que fala direto com o GitHub.
  - Execuções agendadas usam o workflow do **branch padrão** do repositório. Ele precisa ser o `main`, senão o cron roda código ainda não aprovado.
  - Primeira execução real (30/09/2026): 70 coletadas, 30 novas, 30 analisadas em 2 requisições, 241 s de job (setup com cache: 21 s). O modelo principal respondeu 503 e o reserva assumiu sozinho.
  - Este ambiente de desenvolvimento não acessa a API de Secrets do GitHub (bloqueio do proxy). Secrets novos são cadastrados pela usuária em Settings → Secrets and variables → Actions.
- **Saúde e aprendizado (fase 12):**
  - Alerta de fonte: já vinha da fase 8 (push na 3ª falha seguida).
  - Alerta de consumo do Actions: `verificarCotaActions` (em `src/core/pipeline.ts`) roda depois de fechar cada varredura, inclusive as "fora da janela". Compara o consumo estimado do mês sem e com a varredura atual (`minutosActions`) e manda o push só quando cruza 80% da cota (`cruzouLimiteActions`). Como o consumo do mês só cresce, o alerta sai uma vez por mês sem guardar estado. A tela Fontes já pinta o medidor de vermelho a partir de 80%.
  - Aba Descartadas e feedback no prompt: já vinham das fases 6 e 7 (os 15 feedbacks mais recentes entram no prompt).
