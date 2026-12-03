import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MonthPage from './MonthPage';
import type { Transaction } from '../components/TransactionList';

// Fluxo do lançamento rápido com a API simulada: a página do mês é renderizada
// de verdade (navegador de mês, resumo, lista e folha) e só o `fetch` é
// substituído por respostas controladas pelo teste.

const hoje = new Date();
const ANO = hoje.getFullYear();
const MES = hoje.getMonth() + 1;
const DIA = hoje.getDate();

const MES_ATUAL = { id: 'mes-atual', year: ANO, month: MES };

const CATEGORIAS = [
  { id: 'cat-essencial', name: 'Essencial' },
  { id: 'cat-mercado', name: 'Mercado' },
  { id: 'cat-lazer', name: 'Lazer' },
  { id: 'cat-transporte', name: 'Transporte' },
];

interface Chamada {
  metodo: string;
  url: string;
  corpo: Record<string, unknown> | null;
}

function resposta(status: number, body: unknown): Response {
  return { status, json: async () => body } as unknown as Response;
}

// Simula a API do backend: o POST cria o lançamento e ele passa a aparecer
// no GET da listagem, como aconteceria no servidor real.
function criarApiSimulada() {
  const chamadas: Chamada[] = [];
  let lancamentos: Transaction[] = [];

  const fetchSimulado = vi.fn(
    async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada);
      const metodo = init?.method ?? 'GET';
      const corpo =
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : null;
      chamadas.push({ metodo, url, corpo });

      if (metodo === 'GET' && url.endsWith('/api/v1/months')) {
        return resposta(200, { data: [MES_ATUAL] });
      }
      if (metodo === 'GET' && url.endsWith('/api/v1/categories')) {
        return resposta(200, { data: CATEGORIAS });
      }
      if (metodo === 'GET' && url.endsWith('/resumo')) {
        return resposta(200, {
          data: {
            saldo_mes_cents: 0,
            saldo_atual_cents: 0,
            categorias: {
              Essencial: { spent_cents: 0, limit_cents: null, percent_used: null },
              Mercado: { spent_cents: 0, limit_cents: null, percent_used: null },
              Lazer: { spent_cents: 0, limit_cents: null, percent_used: null },
              Transporte: { spent_cents: 0, limit_cents: null, percent_used: null },
            },
          },
        });
      }
      if (
        metodo === 'GET' &&
        url.includes(`/api/v1/months/${ANO}/${MES}/transactions`)
      ) {
        return resposta(200, { data: lancamentos });
      }
      if (metodo === 'POST' && url.endsWith('/api/v1/transactions')) {
        const categoria =
          CATEGORIAS.find((c) => c.id === corpo?.categoryId) ?? null;
        const criado: Transaction = {
          id: 'lancamento-1',
          day: Number(corpo?.day),
          amountCents: Number(corpo?.amountCents),
          type: corpo?.type === 'RECEITA' ? 'RECEITA' : 'DESPESA',
          status: 'PENDENTE',
          isFixed: corpo?.isFixed === true,
          name: String(corpo?.name ?? ''),
          category:
            categoria === null
              ? null
              : { id: categoria.id, name: categoria.name },
          month: { year: ANO, month: MES },
        };
        lancamentos = [...lancamentos, criado];
        return resposta(201, { data: criado });
      }

      return resposta(404, {
        error: { code: 'NOT_FOUND', message: 'Rota não simulada no teste.' },
      });
    },
  );

  return { chamadas, fetchSimulado };
}

describe('lançamento rápido', () => {
  beforeEach(() => {
    localStorage.setItem('financeiro.token', 'token-de-teste');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('preenche valor e Categoria, salva e mostra o lançamento na lista', async () => {
    const { chamadas, fetchSimulado } = criarApiSimulada();
    vi.stubGlobal('fetch', fetchSimulado);
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/']}>
        <MonthPage />
      </MemoryRouter>,
    );

    // Mês carregado, sem lançamentos.
    expect(
      await screen.findByText('Nenhum lançamento neste mês.'),
    ).toBeInTheDocument();

    // Abre a folha de lançamento rápido.
    await user.click(
      screen.getByRole('button', { name: 'Nova movimentação' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Nova movimentação' }),
    ).toBeInTheDocument();

    // Nome digitado (obrigatório) e valor digitado em centavos, exibido em BRL.
    await user.type(screen.getByLabelText('Nome'), 'Mercado do mês');

    const folha = screen.getByRole('dialog', { name: 'Nova movimentação' });
    const campoValor = within(folha).getByDisplayValue('R$ 0,00');
    await user.type(campoValor, '1590');
    expect(campoValor).toHaveValue('R$ 15,90');

    // Despesa exige Categoria: Salvar fica bloqueado até escolher uma.
    const salvar = screen.getByRole('button', { name: 'Salvar' });
    expect(salvar).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Mercado' }));
    expect(salvar).toBeEnabled();

    await user.click(salvar);

    // A folha fecha e a lista recarregada mostra o lançamento criado.
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(await screen.findByText('- R$ 15,90')).toBeInTheDocument();
    expect(screen.getByText('Mercado do mês')).toBeInTheDocument();
    expect(
      screen.getByText('Despesa · Mercado · Pendente'),
    ).toBeInTheDocument();

    // O que foi enviado à API: Despesa de hoje, na Categoria escolhida.
    const envio = chamadas.find(
      (chamada) =>
        chamada.metodo === 'POST' &&
        chamada.url.endsWith('/api/v1/transactions'),
    );
    expect(envio?.corpo).toEqual({
      type: 'DESPESA',
      amountCents: 1590,
      day: DIA,
      name: 'Mercado do mês',
      categoryId: 'cat-mercado',
      isFixed: false,
    });
  });
});
