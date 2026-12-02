import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { formatCents } from '../lib/money';
import type { Month } from './MonthNavigator';

interface ResumoProps {
  month: Month;
  /** Incrementado pelo pai para recarregar o resumo após criar, editar,
   * excluir ou mudar o Status de um lançamento. */
  refreshKey: number;
}

interface BalanceData {
  balance_cents: number;
  balance: string;
  year: number;
  month: number;
}

type Estado =
  | { situacao: 'carregando' }
  | { situacao: 'sucesso'; saldoMes: number; saldoAtual: number }
  | { situacao: 'erro' };

// Cartão de resumo do mês: Saldo do Mês (todas as receitas - despesas) e
// Saldo Atual (só lançamentos pagos), calculados pela API e formatados aqui.
// Na Fase 1 não existe Limite nem percentual usado: nenhum endpoint devolve
// esses dados ainda, então nada é exibido.
export default function MonthSummary({ month, refreshKey }: ResumoProps) {
  const [estado, setEstado] = useState<Estado>({ situacao: 'carregando' });

  useEffect(() => {
    let active = true;
    setEstado({ situacao: 'carregando' });

    async function carregar() {
      try {
        const [resMes, resAtual] = await Promise.all([
          apiFetch(`/api/v1/months/${month.year}/${month.month}/balance`),
          apiFetch(`/api/v1/months/${month.year}/${month.month}/balance-atual`),
        ]);
        if (resMes.status !== 200 || resAtual.status !== 200) {
          throw new Error(`HTTP ${resMes.status}/${resAtual.status}`);
        }
        const mes = (await resMes.json()) as { data: BalanceData };
        const atual = (await resAtual.json()) as { data: BalanceData };
        if (!active) {
          return;
        }
        setEstado({
          situacao: 'sucesso',
          saldoMes: mes.data.balance_cents,
          saldoAtual: atual.data.balance_cents,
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
      )}
    </section>
  );
}
