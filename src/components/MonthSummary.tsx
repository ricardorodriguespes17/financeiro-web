import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatCents } from '../lib/money';
import type { Month } from './MonthNavigator';

interface ResumoProps {
  month: Month;
  /** Incrementado pelo pai para recarregar o resumo após criar, editar,
   * excluir, mudar o Status de um lançamento ou salvar um Limite. */
  refreshKey: number;
}

interface CategoriaResumo {
  name: string;
  limitCents: number | null;
}

interface ResumoData {
  saldo_mes_cents: number;
  saldo_atual_cents: number;
  categorias: Record<
    string,
    { spent_cents: number; limit_cents: number | null; percent_used: number | null }
  >;
}

type Estado =
  | { situacao: 'carregando' }
  | {
      situacao: 'sucesso';
      saldoMes: number;
      saldoAtual: number;
      categorias: CategoriaResumo[];
    }
  | { situacao: 'erro' };

// Cartão de resumo do mês: Saldo do Mês (todas as receitas - despesas),
// Saldo Atual (só lançamentos pagos) e o Limite de cada Categoria, calculados
// pela API e formatados aqui.
export default function MonthSummary({ month, refreshKey }: ResumoProps) {
  const [estado, setEstado] = useState<Estado>({ situacao: 'carregando' });

  useEffect(() => {
    let active = true;
    setEstado({ situacao: 'carregando' });

    async function carregar() {
      try {
        const res = await apiFetch(
          `/api/v1/months/${month.year}/${month.month}/resumo`,
        );
        if (res.status !== 200) {
          throw new Error(`HTTP ${res.status}`);
        }
        const body = (await res.json()) as { data: ResumoData };
        if (!active) {
          return;
        }
        setEstado({
          situacao: 'sucesso',
          saldoMes: body.data.saldo_mes_cents,
          saldoAtual: body.data.saldo_atual_cents,
          categorias: Object.entries(body.data.categorias).map(
            ([name, dados]) => ({ name, limitCents: dados.limit_cents }),
          ),
        });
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
  }, [month.year, month.month, refreshKey]);

  return (
    <section className="resumo" aria-label="Resumo do mês">
      <h2>Resumo</h2>
      {estado.situacao === 'carregando' && <p>Carregando resumo…</p>}
      {estado.situacao === 'erro' && (
        <p role="alert">
          Não foi possível carregar o resumo do mês. Verifique a conexão e tente
          novamente.
        </p>
      )}
      {estado.situacao === 'sucesso' && (
        <>
          <dl>
            <div>
              <dt>Saldo do mês</dt>
              <dd>{formatCents(estado.saldoMes)}</dd>
            </div>
            <div>
              <dt>Saldo atual</dt>
              <dd>{formatCents(estado.saldoAtual)}</dd>
            </div>
          </dl>
          {estado.categorias.length > 0 && (
            <>
              <h3 className="resumo__limites-titulo">Limites</h3>
              <ul className="resumo__limites">
                {estado.categorias.map((categoria) => (
                  <li key={categoria.name}>
                    <span>{categoria.name}</span>
                    <span>
                      {categoria.limitCents === null
                        ? 'Sem limite'
                        : formatCents(categoria.limitCents)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
