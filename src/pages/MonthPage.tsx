import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MonthNavigator from '../components/MonthNavigator';
import type { Month } from '../components/MonthNavigator';
import MonthSummary from '../components/MonthSummary';
import TransactionList from '../components/TransactionList';
import { setToken } from '../lib/api';

// Página do mês: navegação entre meses + resumo + lista de lançamentos.
// O `refreshKey` serve para o resumo e a lista recarregarem depois que um
// lançamento for criado, editado, excluído ou tiver o Status mudado (telas
// 5.7/5.8 chamam `_setRefreshKey` após cada ação bem-sucedida).
export default function MonthPage() {
  const navigate = useNavigate();
  const [month, setMonth] = useState<Month | null>(null);
  const [refreshKey, _setRefreshKey] = useState(0);

  function sair() {
    setToken(null);
    navigate('/login');
  }

  return (
    <main>
      <h1>Gestor Financeiro</h1>
      <MonthNavigator onChange={setMonth} />
      {month !== null && <MonthSummary month={month} refreshKey={refreshKey} />}
      {month !== null && (
        <TransactionList month={month} refreshKey={refreshKey} />
      )}
      <button type="button" onClick={sair}>
        Sair
      </button>
    </main>
  );
}
