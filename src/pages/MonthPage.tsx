import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import MonthNavigator from '../components/MonthNavigator';
import type { Month } from '../components/MonthNavigator';
import MonthLimits from '../components/MonthLimits';
import MonthSummary from '../components/MonthSummary';
import TransactionList from '../components/TransactionList';
import type { Transaction } from '../components/TransactionList';
import TransactionSheet from '../components/TransactionSheet';
import { apiFetch } from '../lib/api';
import { formatCents } from '../lib/money';

// Página do mês: navegação entre meses + resumo + lista de lançamentos +
// folha de lançamento rápido/edição. O `refreshKey` recarrega resumo e
// lista depois de criar, editar, excluir ou mudar o Status de um lançamento.
export default function MonthPage() {
  const navigate = useNavigate();
  const [month, setMonth] = useState<Month | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [criando, setCriando] = useState(false);
  const [emEdicao, setEmEdicao] = useState<Transaction | null>(null);
  const [copyStatus, setCopyStatus] = useState({ copied: 0, already_copied: 0 });
  const [copiando, setCopiando] = useState(false);

  function sair() {
    setToken(null);
    navigate('/login');
  }

  function recarregar() {
    setRefreshKey((chave) => chave + 1);
  }

  function fecharFolha() {
    setCriando(false);
    setEmEdicao(null);
  }

  useEffect(() => {
    // Limpar status de cópia após alguns segundos
    const timeout = setTimeout(() => {
      setCopyStatus({ copied: 0, already_copied: 0 });
    }, 5000);
    return () => clearTimeout(timeout);
  }, [month?.year, month?.month]);

  const folhaAberta = criando || emEdicao !== null;

  return (
    <main>
      <h1>Gestor Financeiro</h1>
      <MonthNavigator onChange={setMonth} />
      <button type="button" onClick={() => setCriando(true)}>
        Nova movimentação
      </button>
      {month !== null && <MonthSummary month={month} refreshKey={refreshKey} />}
      {month !== null && <MonthLimits month={month} onSaved={recarregar} />}
      {month !== null && (
        <TransactionList
          month={month}
          refreshKey={refreshKey}
          onEdit={setEmEdicao}
          onChanged={recarregar}
        />
      )}
      {folhaAberta && month !== null && (
        <TransactionSheet
          month={month}
          transaction={emEdicao ?? undefined}
          onClose={fecharFolha}
          onSaved={() => {
            fecharFolha();
            recarregar();
          }}
        />
      )}
      <button type="button" onClick={sair}>
        Sair
      </button>

      {/* Botão Copiar Fixos do mês anterior */}
      {month !== null && (
        <div className="copy-fixed-bar" aria-label="Copiar lançamentos fixos">
          <button
            type="button"
            onClick={handleCopiarFixos}
            disabled={copiando}
          >
            {copiando ? 'Copiando...' : 'Copiar Fixos do Mês Anterior'}
          </button>
          {copyStatus.copied > 0 || copyStatus.already_copied > 0 && (
            <span className="copy-fixed-toast">
              {copyStatus.copied > 0 && (
                <>
                  {copyStatus.copied} lançamento{"s".repeat(copyStatus.copied > 1 ? 1 : 0)} copiado{"s".repeat(copyStatus.copied > 1 ? 1 : 0)}
                </>
              )}
              {copyStatus.already_copied > 0 && (
                <span>
                  , {copyStatus.already_copied} lançamento{"s".repeat(copyStatus.already_copied > 1 ? 1 : 0)} j{"á".repeat(copyStatus.already_copied > 1 ? 1 : 0)} existente{"s".repeat(copyStatus.already_copied > 1 ? 1 : 0)}
                </span>
              )}
            </span>
          )}
        </div>
      )}
    </main>
  );

  async function handleCopiarFixos() {
    setCopyStatus({ copied: 0, already_copied: 0 });
    setCopiando(true);
    try {
      const res = await apiFetch(
        `/api/v1/months/${month!.year}/${month!.month}/copy-fixed`,
        { method: 'POST' }
      );
      const data = await res.json();
      setCopyStatus({
        copied: data.data.copied,
        already_copied: data.data.already_copied,
      });
      if (data.data.copied > 0 || data.data.already_copied > 0) {
        recarregar();
      }
    } catch {
      // Erro - pode mostrar toast depois
    } finally {
      setCopiando(false);
    }
  }
}