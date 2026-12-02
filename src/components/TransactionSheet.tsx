import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { apiFetch } from '../lib/api';
import MoneyInput from './MoneyInput';
import type { Month } from './MonthNavigator';

interface Category {
  id: string;
  name: string;
}

interface TransactionSheetProps {
  month: Month;
  onClose: () => void;
  onSaved: () => void;
}

type Tipo = 'DESPESA' | 'RECEITA';
type Status = 'PENDENTE' | 'PAGO';

const FORMAS_PAGAMENTO: Array<{ value: string; label: string }> = [
  { value: 'PIX', label: 'Pix' },
  { value: 'CREDITO', label: 'Crédito' },
  { value: 'DEBITO', label: 'Débito' },
  { value: 'DINHEIRO', label: 'Dinheiro' },
];

// Dia padrão: hoje; se o mês aberto não for o atual, o dia de hoje
// ajustado ao último dia daquele mês.
function diaPadrao({ year, month }: Month): number {
  const hoje = new Date();
  const ultimoDiaDoMes = new Date(year, month, 0).getDate();
  if (hoje.getFullYear() === year && hoje.getMonth() + 1 === month) {
    return hoje.getDate();
  }
  return Math.min(hoje.getDate(), ultimoDiaDoMes);
}

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

// Folha de lançamento rápido (wireframe da tarefa 5.7): Despesa em 3 toques
// (valor, Categoria, Salvar) e Receita em 2 (valor, Salvar).
export default function TransactionSheet({ month, onClose, onSaved }: TransactionSheetProps) {
  const [tipo, setTipo] = useState<Tipo>('DESPESA');
  const [valorCents, setValorCents] = useState(0);
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [categorias, setCategorias] = useState<Category[] | null>(null);
  const [detalhesAbertos, setDetalhesAbertos] = useState(false);
  const [dia, setDia] = useState(() => String(diaPadrao(month)));
  const [formaPagamento, setFormaPagamento] = useState('');
  const [status, setStatus] = useState<Status>('PENDENTE');
  const [fixo, setFixo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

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
          setCategorias([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const salvavel =
    valorCents > 0 && (tipo === 'RECEITA' || categoriaId !== null);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!salvavel || salvando) {
      return;
    }
    setErro(null);
    setSalvando(true);
    try {
      const corpo = {
        type: tipo,
        amountCents: valorCents,
        day: Number(dia),
        ...(tipo === 'DESPESA' && categoriaId !== null ? { categoryId: categoriaId } : {}),
        ...(tipo === 'DESPESA' && formaPagamento !== ''
          ? { paymentMethod: formaPagamento }
          : {}),
        isFixed: fixo,
      };
      const res = await apiFetch('/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      });
      if (res.status !== 201) {
        const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
        setErro(body?.error?.message ?? `Falha ao salvar (HTTP ${res.status}).`);
        return;
      }

      // A criação pela API é sempre PENDENTE; para "Pago" o status é
      // atualizado logo em seguida pela própria API.
      if (status === 'PAGO') {
        const criado = (await res.json()) as { data: { id: string } };
        const resStatus = await apiFetch(`/api/v1/transactions/${criado.data.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'PAGO' }),
        });
        if (resStatus.status !== 200) {
          // O lançamento já existe como Pendente; fecha e atualiza a lista
          // para o usuário ver o estado real.
          onSaved();
          return;
        }
      }

      onSaved();
    } catch {
      setErro('Não foi possível conectar à API. Verifique se o backend está rodando.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Nova movimentação"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet__header">
          <h2>Nova movimentação</h2>
          <button type="button" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </header>
        <form onSubmit={salvar}>
          <div className="sheet__tipo" role="group" aria-label="Tipo">
            <button
              type="button"
              aria-pressed={tipo === 'DESPESA'}
              onClick={() => setTipo('DESPESA')}
            >
              Despesa
            </button>
            <button
              type="button"
              aria-pressed={tipo === 'RECEITA'}
              onClick={() => setTipo('RECEITA')}
            >
              Receita
            </button>
          </div>

          <MoneyInput
            valueCents={valorCents}
            onChange={setValorCents}
            autoFocus
          />

          {tipo === 'DESPESA' && (
            <fieldset className="sheet__categorias">
              <legend>Categoria</legend>
              {categorias === null && <span>Carregando categorias…</span>}
              {categorias !== null &&
                categorias.map((categoria) => (
                  <button
                    type="button"
                    key={categoria.id}
                    aria-pressed={categoriaId === categoria.id}
                    onClick={() => setCategoriaId(categoria.id)}
                  >
                    {categoria.name}
                  </button>
                ))}
            </fieldset>
          )}

          <button
            type="button"
            className="sheet__toggle"
            aria-expanded={detalhesAbertos}
            onClick={() => setDetalhesAbertos((aberto) => !aberto)}
          >
            {detalhesAbertos ? '▾ Menos detalhes' : '▸ Mais detalhes'}
          </button>

          {detalhesAbertos && (
            <div className="sheet__detalhes">
              <label>
                Dia
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dia}
                  onChange={(e) => setDia(e.target.value)}
                />
              </label>
              {tipo === 'DESPESA' && (
                <label>
                  Forma de pagamento
                  <select
                    value={formaPagamento}
                    onChange={(e) => setFormaPagamento(e.target.value)}
                  >
                    <option value="">Nenhuma</option>
                    {FORMAS_PAGAMENTO.map((forma) => (
                      <option key={forma.value} value={forma.value}>
                        {forma.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Status)}
                >
                  <option value="PENDENTE">Pendente</option>
                  <option value="PAGO">Pago</option>
                </select>
              </label>
              <label className="sheet__fixo">
                <input
                  type="checkbox"
                  checked={fixo}
                  onChange={(e) => setFixo(e.target.checked)}
                />
                Fixo
              </label>
            </div>
          )}

          {erro !== null && <p role="alert">{erro}</p>}

          <button type="submit" disabled={!salvavel || salvando}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>
        </form>
      </div>
    </div>
  );
}
