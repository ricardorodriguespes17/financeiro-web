import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatCents } from '../lib/money';
import type { Month } from './MonthNavigator';

interface Category {
  id: string;
  name: string;
}

// Formato exato do GET /api/v1/months/:year/:month/transactions.
export interface Transaction {
  id: string;
  day: number;
  amountCents: number;
  type: 'DESPESA' | 'RECEITA';
  status: 'PENDENTE' | 'PAGO';
  isFixed: boolean;
  name: string;
  category: { id: string; name: string } | null;
  month: { year: number; month: number };
}

interface TransactionListProps {
  month: Month;
  /** Incrementado pelo pai para recarregar a lista após criar, editar,
   * excluir ou mudar o Status de um lançamento. */
  refreshKey: number;
  /** Abre o formulário de edição para o lançamento escolhido. */
  onEdit: (transaction: Transaction) => void;
  /** Chamado após editar/excluir/altear Status para o pai recarregar tudo. */
  onChanged: () => void;
}

type Grupo = { day: number; items: Transaction[] };

type Estado =
  | { situacao: 'carregando' }
  | { situacao: 'sucesso'; grupos: Grupo[] }
  | { situacao: 'erro' };

const TIPO_TEXTO = { DESPESA: 'Despesa', RECEITA: 'Receita' } as const;
const STATUS_TEXTO = { PAGO: 'Pago', PENDENTE: 'Pendente' } as const;

// Agrupa os lançamentos por dia, aproveitando que a API já devolve
// ordenado por dia crescente.
function agruparPorDia(transactions: Transaction[]): Grupo[] {
  const grupos: Grupo[] = [];
  for (const transaction of transactions) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo !== undefined && ultimo.day === transaction.day) {
      ultimo.items.push(transaction);
    } else {
      grupos.push({ day: transaction.day, items: [transaction] });
    }
  }
  return grupos;
}

// Lista de lançamentos do mês. O filtro por Categoria repassa o
// `categoryId` à API, que já devolve só Despesas da categoria escolhida.
// Cada linha permite alternar Status (um toque), editar e excluir.
export default function TransactionList({
  month,
  refreshKey,
  onEdit,
  onChanged,
}: TransactionListProps) {
  const [estado, setEstado] = useState<Estado>({ situacao: 'carregando' });
  const [categorias, setCategorias] = useState<Category[] | null>(null);
  const [erroCategorias, setErroCategorias] = useState(false);
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [acaoEmAndamento, setAcaoEmAndamento] = useState<string | null>(null);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    apiFetch('/api/v1/categories')
      .then(async (res) => {
        if (res.status !== 200) {
          throw new Error(`HTTP ${res.status}`);
        }
        const body = (await res.json()) as { data: Category[] };
        if (active) {
          setCategorias(body.data);
        }
      })
      .catch(() => {
        if (active) {
          setErroCategorias(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setEstado({ situacao: 'carregando' });

    async function carregar() {
      try {
        const query =
          filtroCategoria === ''
            ? ''
            : `?categoryId=${encodeURIComponent(filtroCategoria)}`;
        const res = await apiFetch(
          `/api/v1/months/${month.year}/${month.month}/transactions${query}`,
        );
        if (res.status !== 200) {
          throw new Error(`HTTP ${res.status}`);
        }
        const body = (await res.json()) as { data: Transaction[] };
        if (!active) {
          return;
        }
        setEstado({ situacao: 'sucesso', grupos: agruparPorDia(body.data) });
      } catch {
        if (active) {
          setEstado({ situacao: 'erro' });
        }
      }
    }

    carregar();

    return () => {
      active = false;
    };
  }, [month.year, month.month, refreshKey, filtroCategoria]);

  // Alternar Status: um único toque na própria lista.
  async function alternarStatus(transaction: Transaction) {
    setErroAcao(null);
    setAcaoEmAndamento(transaction.id);
    try {
      const res = await apiFetch(`/api/v1/transactions/${transaction.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: transaction.status === 'PAGO' ? 'PENDENTE' : 'PAGO',
        }),
      });
      if (res.status !== 200) {
        setErroAcao('Não foi possível alterar o Status do lançamento.');
        return;
      }
      onChanged();
    } catch {
      setErroAcao('Não foi possível conectar à API.');
    } finally {
      setAcaoEmAndamento(null);
    }
  }

  async function excluir(transaction: Transaction) {
    if (!window.confirm('Excluir este lançamento?')) {
      return;
    }
    setErroAcao(null);
    setAcaoEmAndamento(transaction.id);
    try {
      const res = await apiFetch(`/api/v1/transactions/${transaction.id}`, {
        method: 'DELETE',
      });
      if (res.status !== 200) {
        setErroAcao('Não foi possível excluir o lançamento.');
        return;
      }
      onChanged();
    } catch {
      setErroAcao('Não foi possível conectar à API.');
    } finally {
      setAcaoEmAndamento(null);
    }
  }

  return (
    <section className="transacoes" aria-label="Lançamentos do mês">
      <h2>Lançamentos</h2>
      <label>
        Categoria
        <select
          value={filtroCategoria}
          onChange={(e) => setFiltroCategoria(e.target.value)}
          disabled={categorias === null}
        >
          <option value="">Todas</option>
          {categorias !== null &&
            categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.name}
              </option>
            ))}
        </select>
      </label>
      {erroCategorias && (
        <p role="alert">Não foi possível carregar as categorias.</p>
      )}
      {erroAcao !== null && <p role="alert">{erroAcao}</p>}
      {estado.situacao === 'carregando' && <p>Carregando lançamentos…</p>}
      {estado.situacao === 'erro' && (
        <p role="alert">
          Não foi possível carregar os lançamentos. Verifique a conexão e tente
          novamente.
        </p>
      )}
      {estado.situacao === 'sucesso' &&
        (estado.grupos.length === 0 ? (
          <p>
            {filtroCategoria === ''
              ? 'Nenhum lançamento neste mês.'
              : 'Nenhum lançamento nesta categoria.'}
          </p>
        ) : (
          estado.grupos.map((grupo) => (
            <div key={grupo.day}>
              <h3 className="transacoes__dia">Dia {grupo.day}</h3>
              <ul>
                {grupo.items.map((transaction) => {
                  // Despesa e Receita são distinguíveis pelo sinal do valor,
                  // e o texto do tipo reforça; nenhuma delas depende só de cor.
                  const detalhes = [
                    TIPO_TEXTO[transaction.type],
                    transaction.category?.name ?? null,
                    STATUS_TEXTO[transaction.status],
                    transaction.isFixed ? 'Fixo' : null,
                  ].filter((parte) => parte !== null);
                  const ocupado = acaoEmAndamento === transaction.id;
                  return (
                    <li key={transaction.id}>
                      <span className="transacoes__nome">{transaction.name}</span>
                      <span className="transacoes__valor">
                        {transaction.type === 'DESPESA' ? '-' : '+'}{' '}
                        {formatCents(transaction.amountCents)}
                      </span>
                      <span className="transacoes__detalhes">
                        {detalhes.join(' · ')}
                      </span>
                      <div className="transacoes__acoes">
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => alternarStatus(transaction)}
                        >
                          {transaction.status === 'PAGO'
                            ? 'Marcar pendente'
                            : 'Marcar pago'}
                        </button>
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => onEdit(transaction)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => excluir(transaction)}
                        >
                          Excluir
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        ))}
    </section>
  );
}
