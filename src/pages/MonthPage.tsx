import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MonthNavigator from '../components/MonthNavigator';
import type { Month } from '../components/MonthNavigator';
import MonthLimits from '../components/MonthLimits';
import MonthSummary from '../components/MonthSummary';
import TransactionList from '../components/TransactionList';
import type { Transaction } from '../components/TransactionList';
import TransactionSheet from '../components/TransactionSheet';
import { setToken } from '../lib/api';

// Página do mês: navegação entre meses + resumo + lista de lançamentos +
// folha de lançamento rápido/edição. O `refreshKey` recarrega resumo e
// lista depois de criar, editar, excluir ou mudar o Status de um lançamento.
export default function MonthPage() {
  const navigate = useNavigate();
  const [month, setMonth] = useState<Month | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [criando, setCriando] = useState(false);
  const [emEdicao, setEmEdicao] = useState<Transaction | null>(null);

  function sair() {
    setToken(null);
    navigate('/login');
  }

  function recarregar() {
    setRefreshKey((chave) => chave + 1);
  }

  const folhaAberta = criando || emEdicao !== null;

  function fecharFolha() {
    setCriando(false);
    setEmEdicao(null);
  }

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
    </main>
  );
}
