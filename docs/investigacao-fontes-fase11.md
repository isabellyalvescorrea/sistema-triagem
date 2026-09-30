# Investigação de novas fontes: GetNinjas, Trampos.co e BRFreelas (fase 11)

Data: 30/09/2026. Foram 16 requisições no total, com 2 a 4 segundos de intervalo, User-Agent identificado (`RadarDeFreelas/1.0`) e sem login.

## Resumo

| Fonte | HTML/JS | Anti-robô | `robots.txt` | Pedidos de site acessíveis? | Veredito |
|---|---|---|---|---|---|
| **GetNinjas** | Servidor (HTML completo) | Nenhuma | Permite as categorias; bloqueia `/pros/*`, `/usuarios` e paginação | **Não.** A página pública só mostra exemplos antigos marcados como "Pedido atendido" | **Inviável** |
| **Trampos.co** | App em JavaScript, dados numa API JSON pública (`/api/v2/opportunities`) | Nenhuma | Permite tudo, exceto `/admin/` | Sim, mas quase não há freelas de site | **Viável, mas pouco útil agora** (melhor para a futura modalidade CLT) |
| **BRFreelas** (`brfreelas.com.br`) | Servidor | Nenhuma | Permite tudo, exceto `/admin/` e `/api/` | **Não existe:** é uma agência que vende serviços, sem quadro de projetos | **Não é fonte** |

## GetNinjas

- **Modelo:** o cliente pede orçamento, e os profissionais cadastrados recebem os pedidos no app ou na área logada. Para ver o contato e responder, o profissional **paga por pedido com créditos** comprados na plataforma. O valor varia por categoria e só aparece na área do profissional, que o `robots.txt` bloqueia (`/pros/*`) e exige login.
- **Páginas públicas** (ex.: `/design-e-tecnologia/desenvolvimento-de-sites-e-sistemas`): trazem "Esses são os últimos pedidos para essa categoria", mas é material de vitrine.
  - Cada item tem só primeiro nome, trecho do pedido e o selo **"Pedido atendido"**.
  - Não tem data, link, orçamento nem forma de responder.
  - Os exemplos vistos eram, na maioria, sistemas e e-commerce, fora do perfil.
- **Por que é inviável:**
  - Os pedidos em aberto só existem na área logada, e a regra 1 do projeto proíbe login nas plataformas.
  - Responder custa créditos, o que contraria a restrição de custo zero e o modelo de "a usuária decide e envia a proposta".

## Trampos.co

- Plataforma de vagas de **Comunicação e TI**. O site (Ember.js) carrega as vagas de uma API JSON pública, `https://trampos.co/api/v2/opportunities?tp=<tipo>&page=<n>`, com 12 vagas por página.
- **Campos por vaga:** id, título, tipo (`emprego`, `estagio`, `freela`, `banco-talentos`), categoria, cidade/UF, salário ("NÃO DIVULGADA" ou faixa em R$), data de publicação e empresa. A descrição completa fica em `/api/v2/opportunities/<id>`.
- **Volume (30/09/2026):** 232 vagas ativas, sendo **209 empregos**, 8 estágios, 6 de banco de talentos e só **9 freelas**.
  - Os 9 freelas do mês são quase todos postos temporários em agências: produtor de eventos, mídia paga, motion, planejamento.
  - Só **1** tem relação com a área dela: "Analista HTML" (R$ 2.000 a 2.500).
- **Conclusão:** é tecnicamente fácil de integrar, mas renderia cerca de um pedido útil por mês na modalidade freelancer. Faz mais sentido quando a **modalidade CLT** entrar (fase futura), já que 90% do conteúdo é emprego.

## BRFreelas

- O domínio `brfreelas.com.br` é o site de uma **agência de serviços digitais**: WordPress, lojas virtuais, agentes de IA, "diagnóstico gratuito" pelo WhatsApp.
- O sitemap tem só serviços, preços, setores e blog. Não há projetos publicados por clientes; a agência seria concorrente, não fonte.
- Os domínios parecidos testados (`brfreelas.com`, `brfreelas.net`, `br-freelas.com.br`, `brfreela.com.br`) não existem.

## Deduplicação entre plataformas

A fase 11 incluía a deduplicação entre plataformas (seção 6, etapa 3), que só é necessária com mais de uma fonte ativa. Como nenhuma fonte nova entra agora, ela passa para a fase da Workana por e-mail, a próxima fonte real.
