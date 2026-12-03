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
  spentCents: number;
  limitCents: number | null;
  percentUsed: number | null;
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
            ([name, dados]) => ({
              name,
              spentCents: dados.spent_cents,
              limitCents: dados.limit_cents,
              percentUsed: dados.percent_used,
            }),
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
                {estado.categorias.map((categoria) => {
                  // Sem Limite: mostra só o gasto da Categoria.
                  if (categoria.limitCents === null) {
                    return (
                      <li key={categoria.name} className="resumo__limite">
                        <div className="resumo__limite-cabecalho">
                          <span className="resumo__limite-nome">
                            {categoria.name}
                          </span>
                          <span className="resumo__limite-gasto">
                            Gasto {formatCents(categoria.spentCents)}
                          </span>
                        </div>
                      </li>
                    );
                  }

                  const percentual = categoria.percentUsed;
                  const excedido = percentual !== null && percentual > 100;
                  const largura =
                    percentual === null ? 0 : Math.min(percentual, 100);
                  return (
                    <li
                      key={categoria.name}
                      className={`resumo__limite${excedido ? ' resumo__limite--excedido' : ''}`}
                    >
                      <div className="resumo__limite-cabecalho">
                        <span className="resumo__limite-nome">
                          {categoria.name}
                        </span>
                        <span className="resumo__limite-percentual">
                          {percentual === null
                            ? '—'
                            : `${Math.round(percentual)}%`}
                        </span>
                      </div>
                      <span className="resumo__limite-valores">
                        Gasto {formatCents(categoria.spentCents)} · Limite{' '}
                        {formatCents(categoria.limitCents)}
                      </span>
                      <div
                        className="resumo__barra"
                        role="progressbar"
                        aria-label={`${categoria.name}: uso do limite`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(largura)}
                        aria-valuetext={
                          percentual === null
                            ? 'Sem percentual'
                            : `${Math.round(percentual)}% do limite usado`
                        }
                      >
                        <div
                          className="resumo__barra-preenchida"
                          style={{ width: `${largura}%` }}
                        />
                      </div>
                      {excedido && (
                        <p className="resumo__excedido">Acima do limite</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
