import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';

export interface Month {
  id: string;
  year: number;
  month: number;
}

interface MonthNavigatorProps {
  /** Chamado quando um mês termina de ser carregado, inclusive o atual na montagem. */
  onChange: (month: Month) => void;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

// Rótulo do mês/ano exibido entre as setas: "Novembro de 2026".
function monthLabel({ year, month }: { year: number; month: number }): string {
  return `${MONTH_NAMES[month - 1]} de ${year}`;
}

function currentMonth(): { year: number; month: number } {
  const today = new Date();
  return { year: today.getFullYear(), month: today.getMonth() + 1 };
}

function addMonths({ year, month }: { year: number; month: number }, delta: number) {
  const totalMonths = year * 12 + (month - 1) + delta;
  return { year: Math.floor(totalMonths / 12), month: (totalMonths % 12) + 1 };
}

// Listagem (2.4): meses que já existem para o usuário.
async function listMonths(): Promise<Month[]> {
  const res = await apiFetch('/api/v1/months');
  if (res.status !== 200) {
    throw new Error(`HTTP ${res.status}`);
  }
  const body = (await res.json()) as { data: Month[] };
  return body.data;
}

// Abertura (2.1): cria o mês se não existir; a API devolve 201 ou 200.
async function openMonth(year: number, month: number): Promise<Month> {
  const res = await apiFetch(`/api/v1/months/${year}/${month}`, { method: 'PUT' });
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`HTTP ${res.status}`);
  }
  const body = (await res.json()) as { data: Month };
  return body.data;
}

// Navegação de mês: inicia no mês atual, usa a listagem para saber o que já
// existe e chama a abertura ao entrar em um mês que ainda não foi criado.
export default function MonthNavigator({ onChange }: MonthNavigatorProps) {
  const [months, setMonths] = useState<Month[]>([]);
  const [selected, setSelected] = useState<Month | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Evita repetir a busca/abertura quando o pai passa uma função inline.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let active = true;

    async function loadCurrentMonth() {
      try {
        const list = await listMonths();
        const today = currentMonth();
        const existing = list.find((m) => m.year === today.year && m.month === today.month);
        const opened = existing ?? (await openMonth(today.year, today.month));

        if (!active) {
          return;
        }
        setMonths(existing ? list : [...list, opened]);
        setSelected(opened);
        onChangeRef.current(opened);
      } catch {
        if (active) {
          setError('Não foi possível carregar o mês atual. Tente novamente.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadCurrentMonth();

    return () => {
      active = false;
    };
  }, []);

  async function navigate(delta: number) {
    if (selected === null || loading) {
      return;
    }

    const target = addMonths(selected, delta);
    setLoading(true);
    setError(null);

    try {
      const existing = months.find((m) => m.year === target.year && m.month === target.month);
      const opened = existing ?? (await openMonth(target.year, target.month));

      setMonths((previous) =>
        previous.some((m) => m.id === opened.id) ? previous : [...previous, opened],
      );
      setSelected(opened);
      onChangeRef.current(opened);
    } catch {
      setError(`Não foi possível abrir ${monthLabel(target)}. Tente novamente.`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <nav className="month-nav" aria-label="Navegação entre meses">
        <button
          type="button"
          onClick={() => navigate(-1)}
          disabled={selected === null || loading}
        >
          Anterior
        </button>
        <span className="month-nav__label" aria-live="polite">
          {selected === null ? '…' : monthLabel(selected)}
        </span>
        <button
          type="button"
          onClick={() => navigate(1)}
          disabled={selected === null || loading}
        >
          Próximo
        </button>
      </nav>
      {error !== null && <p role="alert">{error}</p>}
    </>
  );
}
