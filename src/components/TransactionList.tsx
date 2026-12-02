import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatCents } from '../lib/money';
import type { Month } from './MonthNavigator';

interface Category {
  id: string;
  name: string;
}

// Formato exato do GET /api/v1/months/:year/:month/transactions.
interface Transaction {
  id: string;
  day: number;
  amountCents: number;
  type: 'DESPESA' | 'RECEITA';
  status: 'PENDENTE' | 'PAGO';
  isFixed: boolean;
  category: { id: string; name: string } | null;
  month: { year: number; month: number };
}

interface TransactionListProps {
  month: Month;
  /** Incrementado pelo pai para recarregar a lista após criar, editar,
   * excluir ou mudar o Status de um lançamento. */
  refreshKey: number;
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
export default function TransactionList({ month, refreshKey }: TransactionListProps) {
  const [estado, setEstado] = useState<Estado>({ situacao: 'carregando' });
  const [categorias, setCategorias] = useState<Category[] | null>(null);
  const [erroCategorias, setErroCategorias] = useState(false);
  const [filtroCategoria, setFiltroCategoria] = useState('');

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
      {estado.situacao === 'carregando' && <p>Carregando lançamentos…</p>}
      {estado.situacao === 'erro' && (
        <p role="alert">Não foi possível carregar os lançamentos.</p>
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
                  return (
                    <li key={transaction.id}>
                      <span className="transacoes__valor">
                        {transaction.type === 'DESPESA' ? '-' : '+'}{' '}
                        {formatCents(transaction.amountCents)}
                      </span>
                      <span className="transacoes__detalhes">
                        {detalhes.join(' · ')}
                      </span>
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
