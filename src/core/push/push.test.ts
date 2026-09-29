import { describe, expect, it } from 'vitest';
import { registradorSilencioso } from '../log';
import { criarNotificador, inscricaoPushSchema, lerAmbientePush, type InscricaoPush } from './envio';
import {
  mensagemFonteParou,
  mensagemOportunidade,
  mensagemTeste,
  mensagensDaVarredura,
  type OportunidadeNotificavel,
} from './mensagens';

const AGORA = new Date('2026-09-28T15:00:00Z'); // 12:00 em São Paulo
const nomeFonte = (id: string) => ({ '99freelas': '99Freelas' })[id] ?? id;

const oportunidade = (extra: Partial<OportunidadeNotificavel> = {}): OportunidadeNotificavel => ({
  id: '0b8f6a1e-8d0a-4a51-9b43-3f2d6c1e7a10',
  titulo: 'Landing page para clínica odontológica',
  nota: 86,
  fonte: '99freelas',
  numPropostas: 3,
  publicadoEm: new Date(AGORA.getTime() - 40 * 60_000),
  orcamentoTexto: 'R$ 400,00 - R$ 800,00',
  orcamentoMin: 400,
  orcamentoMax: 800,
  ...extra,
});

describe('mensagens de push (seção 10)', () => {
  it('segue exatamente o formato do exemplo da especificação', () => {
    expect(mensagemOportunidade(oportunidade(), nomeFonte, AGORA)).toEqual({
      titulo: '⭐ 86 · Landing page para clínica odontológica',
      corpo: '99Freelas · 3 propostas · há 40 min · R$ 400–800',
      url: '/oportunidades/0b8f6a1e-8d0a-4a51-9b43-3f2d6c1e7a10',
      tag: 'oportunidade-0b8f6a1e-8d0a-4a51-9b43-3f2d6c1e7a10',
    });
  });

  it('omite o que não se sabe e mantém "Aberto" como está', () => {
    const mensagem = mensagemOportunidade(
      oportunidade({ numPropostas: null, publicadoEm: null, orcamentoMin: null, orcamentoMax: null, orcamentoTexto: 'Aberto' }),
      nomeFonte,
      AGORA,
    );
    expect(mensagem.corpo).toBe('99Freelas · Aberto');
    expect(mensagemOportunidade(oportunidade({ numPropostas: 1 }), nomeFonte, AGORA).corpo).toContain('1 proposta ·');
    expect(
      mensagemOportunidade(oportunidade({ orcamentoTexto: null, orcamentoMin: null, orcamentoMax: null }), nomeFonte, AGORA).corpo,
    ).toBe('99Freelas · 3 propostas · há 40 min');
  });

  it('encurta títulos longos e junta espaços', () => {
    const { titulo } = mensagemOportunidade(oportunidade({ titulo: `Site   ${'muito '.repeat(40)}` }), nomeFonte, AGORA);
    expect(titulo.length).toBeLessThanOrEqual(100);
    expect(titulo.endsWith('…')).toBe(true);
    expect(titulo).not.toMatch(/\s{2}/);
  });

  it('até 3 oportunidades: uma notificação para cada, melhores notas primeiro', () => {
    const mensagens = mensagensDaVarredura(
      [oportunidade({ id: 'a', nota: 72 }), oportunidade({ id: 'b', nota: 91 }), oportunidade({ id: 'c', nota: 80 })],
      nomeFonte,
      AGORA,
    );
    expect(mensagens.map((mensagem) => mensagem.url)).toEqual(['/oportunidades/b', '/oportunidades/c', '/oportunidades/a']);
  });

  it('mais de 3: uma notificação só ("5 novas oportunidades, melhor nota 91") que abre a lista', () => {
    const notas = [75, 91, 80, 72, 88];
    const [mensagem, ...resto] = mensagensDaVarredura(
      notas.map((nota, i) => oportunidade({ id: String(i), nota, titulo: `Projeto ${nota}` })),
      nomeFonte,
      AGORA,
    );
    expect(resto).toEqual([]);
    expect(mensagem).toEqual({
      titulo: '5 novas oportunidades, melhor nota 91',
      corpo: '91 · Projeto 91\n88 · Projeto 88\n80 · Projeto 80',
      url: '/oportunidades?veredito=encaixa&ordem=nota',
      tag: 'oportunidades-agrupadas',
    });
  });

  it('nada para notificar, nenhuma mensagem', () => {
    expect(mensagensDaVarredura([], nomeFonte, AGORA)).toEqual([]);
  });

  it('teste e alerta de fonte', () => {
    expect(mensagemTeste(AGORA)).toMatchObject({ titulo: '⭐ 90 · Notificação de teste', url: '/' });
    expect(mensagemTeste(AGORA).corpo).toContain('12:00');
    expect(mensagemFonteParou('99Freelas', 3)).toMatchObject({ titulo: '⚠️ 99Freelas parou de responder', url: '/fontes' });
  });
});

const inscricao = (n: number): InscricaoPush => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/aparelho-${n}`,
  keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
});

describe('envio de push', () => {
  function repositorio(inscricoes: InscricaoPush[]) {
    const removidas: string[] = [];
    return {
      removidas,
      repositorio: {
        listar: async () => inscricoes.filter((item) => !removidas.includes(item.endpoint)),
        remover: async (endpoint: string) => {
          removidas.push(endpoint);
        },
      },
    };
  }

  it('entrega para todos os aparelhos com a mensagem em JSON', async () => {
    const enviados: { endpoint: string; corpo: string }[] = [];
    const { repositorio: repo } = repositorio([inscricao(1), inscricao(2)]);
    const notificador = criarNotificador({
      repositorio: repo,
      log: registradorSilencioso,
      enviarPush: async (alvo, corpo) => {
        enviados.push({ endpoint: alvo.endpoint, corpo });
      },
    });
    const resultado = await notificador.enviar(mensagemTeste(AGORA));
    expect(resultado).toEqual({ inscricoes: 2, entregues: 2, removidas: 0, falhas: 0 });
    expect(JSON.parse(enviados[0].corpo)).toMatchObject({ titulo: '⭐ 90 · Notificação de teste', url: '/' });
  });

  it('remove inscrições que o serviço deu como mortas (404/410) e conta as outras falhas', async () => {
    const { repositorio: repo, removidas } = repositorio([inscricao(1), inscricao(2), inscricao(3), inscricao(4)]);
    const status: Record<string, number> = { 'aparelho-1': 410, 'aparelho-2': 404, 'aparelho-3': 500 };
    const notificador = criarNotificador({
      repositorio: repo,
      log: registradorSilencioso,
      enviarPush: async (alvo) => {
        const codigo = status[alvo.endpoint.split('/').pop()!];
        if (codigo) throw Object.assign(new Error(`HTTP ${codigo}`), { statusCode: codigo });
      },
    });
    const resultado = await notificador.enviar(mensagemTeste(AGORA));
    expect(resultado).toEqual({ inscricoes: 4, entregues: 1, removidas: 2, falhas: 1 });
    expect(removidas.sort()).toEqual([inscricao(1).endpoint, inscricao(2).endpoint]);
  });

  it('exige chaves VAPID ou uma função de envio', () => {
    expect(() => criarNotificador({ repositorio: repositorio([]).repositorio, log: registradorSilencioso })).toThrow();
  });
});

describe('ambiente de push', () => {
  const env = (extra: Record<string, string>) => ({ NODE_ENV: 'test', ...extra }) as NodeJS.ProcessEnv;
  const publica = `B${'x'.repeat(86)}`;
  const privada = 'y'.repeat(43);

  it('lê as chaves VAPID e aceita a pública só como NEXT_PUBLIC_', () => {
    expect(lerAmbientePush(env({ VAPID_PUBLIC_KEY: publica, VAPID_PRIVATE_KEY: privada, VAPID_SUBJECT: 'mailto:eu@exemplo.com' }))).toEqual({
      configurado: true,
      vapid: { publica, privada, assunto: 'mailto:eu@exemplo.com' },
    });
    expect(
      lerAmbientePush(env({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: publica, VAPID_PRIVATE_KEY: privada, VAPID_SUBJECT: 'https://radar.exemplo.com' }))
        .configurado,
    ).toBe(true);
  });

  it('aponta o que falta ou está malformado', () => {
    expect(lerAmbientePush(env({}))).toEqual({
      configurado: false,
      faltando: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
    });
    expect(lerAmbientePush(env({ VAPID_PUBLIC_KEY: publica, VAPID_PRIVATE_KEY: privada, VAPID_SUBJECT: 'eu@exemplo.com' }))).toEqual({
      configurado: false,
      faltando: ['VAPID_SUBJECT'],
    });
  });
});

describe('validação da inscrição enviada pelo navegador', () => {
  it('aceita o formato do PushSubscription.toJSON()', () => {
    expect(inscricaoPushSchema.safeParse({ ...inscricao(1), expirationTime: null }).success).toBe(true);
  });

  it('recusa endpoint sem https e chaves ausentes', () => {
    expect(inscricaoPushSchema.safeParse({ ...inscricao(1), endpoint: 'http://fcm.googleapis.com/x' }).success).toBe(false);
    expect(inscricaoPushSchema.safeParse({ endpoint: inscricao(1).endpoint, keys: {} }).success).toBe(false);
  });
});
