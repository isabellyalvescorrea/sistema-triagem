import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIGURACOES_PADRAO, configuracoesSchema } from '../config';
import { casePortfolioSchema } from './portfolio';
import { analiseParaLinha, linhaParaPendente, oportunidadeParaLinha } from './varredura';

/**
 * Aplica as migrations de supabase/migrations num Postgres real (PGlite, em memória)
 * e confere as regras da seção 5: RLS em tudo, nada liberado para anon/authenticated,
 * restrições, funções e dados iniciais.
 */

const PASTA_MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');
const arquivos = readdirSync(PASTA_MIGRATIONS).filter((nome) => nome.endsWith('.sql')).sort();
const sqlDe = (nome: string) => readFileSync(join(PASTA_MIGRATIONS, nome), 'utf8');

const TABELAS = [
  'configuracoes',
  'feedback',
  'fontes_saude',
  'oportunidades',
  'portfolio',
  'propostas',
  'push_inscricoes',
  'tentativas_acesso',
  'uso_ia',
  'varreduras',
];

let db: PGlite;

async function falha(sql: string, parametros: unknown[] = []): Promise<string> {
  try {
    await db.query(sql, parametros);
  } catch (erro) {
    return erro instanceof Error ? erro.message : String(erro);
  }
  throw new Error(`Era esperado erro em: ${sql}`);
}

const oportunidade = (extra: Record<string, unknown> = {}) => ({
  fonte: '99freelas',
  id_externo: `p-${Math.random().toString(36).slice(2)}`,
  url: 'https://www.99freelas.com.br/project/exemplo',
  titulo: 'Landing page para clínica',
  ...extra,
});

async function inserirOportunidade(extra: Record<string, unknown> = {}) {
  const dados = oportunidade(extra);
  const colunas = Object.keys(dados);
  const { rows } = await db.query<{ id: string }>(
    `insert into oportunidades (${colunas.join(', ')}) values (${colunas.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
    Object.values(dados),
  );
  return rows[0].id;
}

beforeAll(async () => {
  db = new PGlite();
  // Papéis que o Supabase já traz prontos.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
  `);
  for (const arquivo of arquivos) {
    await db.exec(sqlDe(arquivo));
  }
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe('migrations', () => {
  it('existem e seguem o padrão de nome do Supabase CLI', () => {
    expect(arquivos.length).toBeGreaterThanOrEqual(2);
    for (const arquivo of arquivos) expect(arquivo).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
  });

  it('criam todas as tabelas da seção 5', async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public' order by tablename`,
    );
    expect(rows.map((linha) => linha.tablename)).toEqual(TABELAS);
  });

  it('podem ser reaplicadas nos dados iniciais sem duplicar nem sobrescrever', async () => {
    await db.query(`update portfolio set nome = 'Editado no painel' where slug = 'talkwise'`);
    await db.exec(sqlDe(arquivos.find((nome) => nome.includes('dados_iniciais'))!));

    const { rows } = await db.query<{ total: number; nome: string }>(
      `select (select count(*)::int from portfolio) as total, (select nome from portfolio where slug = 'talkwise') as nome`,
    );
    expect(rows[0]).toEqual({ total: 4, nome: 'Editado no painel' });
    await db.query(`update portfolio set nome = 'Talkwise English' where slug = 'talkwise'`);
  });
});

describe('segurança (RLS e privilégios)', () => {
  it('RLS está ativado em todas as tabelas', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    );
    expect(rows).toHaveLength(TABELAS.length);
    for (const linha of rows) expect(linha.relrowsecurity, linha.relname).toBe(true);
  });

  it('não existe nenhuma política (nada é público)', async () => {
    const { rows } = await db.query<{ total: number }>(`select count(*)::int as total from pg_policies`);
    expect(rows[0].total).toBe(0);
  });

  it.each(['anon', 'authenticated'])('%s não tem privilégio em nenhuma tabela nem função', async (papel) => {
    for (const tabela of TABELAS) {
      for (const privilegio of ['select', 'insert', 'update', 'delete']) {
        const { rows } = await db.query<{ pode: boolean }>(`select has_table_privilege($1, $2, $3) as pode`, [
          papel,
          `public.${tabela}`,
          privilegio,
        ]);
        expect(rows[0].pode, `${papel} ${privilegio} ${tabela}`).toBe(false);
      }
    }
    for (const funcao of ['public.incrementar_uso_ia(date, integer)', 'public.aplicar_retencao()']) {
      const { rows } = await db.query<{ pode: boolean }>(`select has_function_privilege($1, $2, 'execute') as pode`, [
        papel,
        funcao,
      ]);
      expect(rows[0].pode, `${papel} execute ${funcao}`).toBe(false);
    }
  });

  it('anon recebe "permission denied" ao tentar ler', async () => {
    await db.exec('set role anon');
    try {
      await expect(db.query('select * from tentativas_acesso')).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec('reset role');
    }
  });

  it('service_role lê e escreve', async () => {
    await db.exec('set role service_role');
    try {
      const { rows } = await db.query<{ total: number }>('select count(*)::int as total from portfolio');
      expect(rows[0].total).toBe(4);
    } finally {
      await db.exec('reset role');
    }
  });
});

describe('dados iniciais', () => {
  it('configurações iguais aos padrões do código e válidas', async () => {
    const { rows } = await db.query<{ valores: unknown }>('select valores from configuracoes');
    expect(rows).toHaveLength(1);
    expect(configuracoesSchema.parse(rows[0].valores)).toEqual(CONFIGURACOES_PADRAO);
  });

  it('só aceita uma linha de configurações', async () => {
    expect(await falha(`insert into configuracoes (id, valores) values (false, '{}')`)).toMatch(/check/);
  });

  it('portfólio da seção 8, válido para o schema do código', async () => {
    const { rows } = await db.query('select slug, nome, url, nicho, tipo, complexidade, destaques, ativo from portfolio order by slug');
    const casos = rows.map((linha) => casePortfolioSchema.parse(linha));
    expect(casos.map((caso) => caso.slug)).toEqual(['elena-rostova', 'floreser', 'talkwise', 'vaz-monteiro']);
    expect(casos.find((caso) => caso.slug === 'floreser')?.complexidade).toBe('media_alta');
    expect(casos.every((caso) => caso.ativo && caso.destaques.length > 0)).toBe(true);
  });
});

describe('restrições de oportunidades', () => {
  it('nasce pendente de análise e sem notificação', async () => {
    const id = await inserirOportunidade();
    const { rows } = await db.query<{ status: string; notificada: boolean; alertas: string[] }>(
      'select status, notificada, alertas from oportunidades where id = $1',
      [id],
    );
    expect(rows[0]).toEqual({ status: 'pendente_analise', notificada: false, alertas: [] });
  });

  it('não aceita o mesmo projeto duas vezes (fonte + id_externo)', async () => {
    await inserirOportunidade({ id_externo: 'repetido' });
    expect(await falha(`insert into oportunidades (fonte, id_externo, url, titulo)
      values ('99freelas', 'repetido', 'https://x.com', 't')`)).toMatch(/oportunidades_fonte_id_externo_unico/);
  });

  it('exige veredito, nota e data de análise fora do status pendente', async () => {
    expect(await falha(`insert into oportunidades (fonte, id_externo, url, titulo, status)
      values ('99freelas', 'sem-analise', 'https://x.com', 't', 'nova')`)).toMatch(/oportunidades_analise_completa/);

    await inserirOportunidade({ status: 'nova', veredito: 'encaixa', nota: 86, analisado_em: new Date().toISOString() });
  });

  it('recusa valores fora do domínio', async () => {
    expect(await falha(`insert into oportunidades (fonte, id_externo, url, titulo, nota)
      values ('99freelas', 'nota-alta', 'https://x.com', 't', 101)`)).toMatch(/check/);
    expect(await falha(`insert into oportunidades (fonte, id_externo, url, titulo, veredito)
      values ('99freelas', 'veredito', 'https://x.com', 't', 'otimo')`)).toMatch(/check/);
    expect(await falha(`insert into oportunidades (fonte, id_externo, url, titulo, orcamento_min, orcamento_max)
      values ('99freelas', 'orc', 'https://x.com', 't', 800, 400)`)).toMatch(/oportunidades_orcamento_coerente/);
    expect(await falha(`insert into oportunidades (fonte, id_externo, url, titulo)
      values ('99freelas', 'url', 'javascript:alert(1)', 't')`)).toMatch(/check/);
  });

  it('apaga feedback e propostas junto com a oportunidade', async () => {
    const id = await inserirOportunidade();
    await db.query(`insert into feedback (oportunidade_id, tipo) values ($1, 'servia')`, [id]);
    await db.query(`insert into propostas (oportunidade_id, texto) values ($1, 'Olá!')`, [id]);
    await db.query('delete from oportunidades where id = $1', [id]);
    const { rows } = await db.query<{ total: number }>(
      `select (select count(*) from feedback where oportunidade_id = $1)::int
            + (select count(*) from propostas where oportunidade_id = $1)::int as total`,
      [id],
    );
    expect(rows[0].total).toBe(0);
  });
});

describe('tentativas_acesso', () => {
  it('tem a coluna ultima_falha_em e só aceita IP em hash', async () => {
    const hash = 'a'.repeat(64);
    await db.query('insert into tentativas_acesso (ip_hash, tentativas) values ($1, 2)', [hash]);
    const { rows } = await db.query<{ tentativas: number; ultima_falha_em: Date }>(
      'select tentativas, ultima_falha_em from tentativas_acesso where ip_hash = $1',
      [hash],
    );
    expect(rows[0].tentativas).toBe(2);
    expect(rows[0].ultima_falha_em).toBeInstanceOf(Date);

    expect(await falha(`insert into tentativas_acesso (ip_hash) values ('200.1.2.3')`)).toMatch(/check/);
  });
});

describe('funções', () => {
  it('incrementar_uso_ia soma de forma acumulada por dia', async () => {
    const soma = async (quantidade: number) =>
      (await db.query<{ total: number }>(`select incrementar_uso_ia('2026-09-28', $1) as total`, [quantidade])).rows[0]
        .total;
    expect(await soma(1)).toBe(1);
    expect(await soma(3)).toBe(4);
    expect(await soma(-5)).toBe(4); // quantidade negativa é ignorada
    const { rows } = await db.query<{ total: number }>(`select incrementar_uso_ia('2026-09-29') as total`);
    expect(rows[0].total).toBe(1);
  });

  it('aplicar_retencao apaga o que passou de 60 dias, menos propostas enviadas', async () => {
    const analisada = { veredito: 'encaixa', nota: 80, analisado_em: new Date().toISOString() };
    const antiga = await inserirOportunidade({ criado_em: '2020-01-01T00:00:00Z' });
    const antigaEnviada = await inserirOportunidade({ ...analisada, status: 'proposta_enviada', criado_em: '2020-01-01T00:00:00Z' });
    const recente = await inserirOportunidade();
    await db.query(`insert into tentativas_acesso (ip_hash, ultima_falha_em) values ($1, '2020-01-01')`, ['b'.repeat(64)]);

    const { rows } = await db.query<{ apagadas: number }>('select aplicar_retencao() as apagadas');
    expect(rows[0].apagadas).toBe(1);

    const restantes = await db.query<{ id: string }>('select id from oportunidades where id = any($1)', [
      [antiga, antigaEnviada, recente],
    ]);
    expect(restantes.rows.map((linha) => linha.id).sort()).toEqual([antigaEnviada, recente].sort());

    const tentativas = await db.query<{ total: number }>(
      `select count(*)::int as total from tentativas_acesso where ip_hash = $1`,
      ['b'.repeat(64)],
    );
    expect(tentativas.rows[0].total).toBe(0);
  });
});

describe('compatibilidade com o repositório da varredura', () => {
  it('a linha montada por oportunidadeParaLinha entra no banco como pendente, com interessados', async () => {
    const linha = oportunidadeParaLinha('freelancer', {
      fonte: '99freelas',
      idExterno: '787805',
      url: 'https://www.99freelas.com.br/project/criar-site-em-woocommerce-787805',
      titulo: 'Criar site em WooCommerce',
      descricao: 'Preciso de um e-commerce.',
      categoria: 'Web, Mobile & Software › Desenvolvimento Web',
      orcamentoTexto: 'Aberto',
      publicadoEm: new Date('2026-09-28T18:49:44Z'),
      numPropostas: 45,
      numInteressados: 58,
      cliente: { avaliacao: 5, numAvaliacoes: 4, pagamentoVerificado: undefined },
    });
    const colunas = Object.keys(linha);
    const valores = Object.values(linha).map((valor) =>
      valor !== null && typeof valor === 'object' ? JSON.stringify(valor) : valor,
    );
    await db.query(
      `insert into oportunidades (${colunas.join(', ')}) values (${colunas.map((_, i) => `$${i + 1}`).join(', ')})`,
      valores,
    );

    const { rows } = await db.query<{ status: string; num_interessados: number; cliente: unknown; orcamento_min: null }>(
      `select status, num_interessados, cliente, orcamento_min from oportunidades where id_externo = '787805'`,
    );
    expect(rows[0]).toEqual({
      status: 'pendente_analise',
      num_interessados: 58,
      cliente: { avaliacao: 5, numAvaliacoes: 4 },
      orcamento_min: null,
    });
  });

  it('recusa nº de interessados negativo', async () => {
    expect(await falha(`insert into oportunidades (fonte, id_externo, url, titulo, num_interessados)
      values ('99freelas', 'neg', 'https://x.com', 't', -1)`)).toMatch(/check/);
  });
});

describe('ciclo pendente → análise', () => {
  it('a linha pendente vira OportunidadeBruta e a análise grava todos os campos', async () => {
    const { rows } = await db.query(
      `select id, fonte, id_externo, url, titulo, descricao, categoria, orcamento_texto, orcamento_min, orcamento_max,
              publicado_em::text as publicado_em, num_propostas, num_interessados, cliente
       from oportunidades where id_externo = '787805'`,
    );
    const pendente = linhaParaPendente(rows[0]);
    expect(pendente.oportunidade).toMatchObject({ idExterno: '787805', numInteressados: 58, cliente: { avaliacao: 5 } });

    const linha = analiseParaLinha(
      {
        idExterno: '787805',
        veredito: 'nao_encaixa',
        nota: 18,
        motivo: 'E-commerce com gestão de produtos.',
        escopoResumido: 'Loja virtual em WooCommerce',
        complexidade: 'alta',
        casePortfolio: null,
        alertas: ['muitos interessados'],
      },
      new Date('2026-09-28T21:00:00Z'),
      'gemini-3.8-flash',
    );
    const colunas = Object.keys(linha);
    await db.query(
      `update oportunidades set ${colunas.map((coluna, i) => `${coluna} = $${i + 1}`).join(', ')} where id = $${colunas.length + 1}`,
      [...Object.values(linha), pendente.id],
    );
    const { rows: depois } = await db.query<{ status: string; veredito: string; nota: number; alertas: string[]; modelo_ia: string }>(
      `select status, veredito, nota, alertas, modelo_ia from oportunidades where id = $1`,
      [pendente.id],
    );
    expect(depois[0]).toEqual({
      status: 'nova',
      veredito: 'nao_encaixa',
      nota: 18,
      alertas: ['muitos interessados'],
      modelo_ia: 'gemini-3.8-flash',
    });
  });
});
