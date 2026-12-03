import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { apiFetch } from '../lib/api';
import { trackEvent } from '../lib/events';
import MoneyInput from './MoneyInput';
import type { Month } from './MonthNavigator';
import type { Transaction } from './TransactionList';

interface Category {
  id: string;
  name: string;
}

interface TransactionSheetProps {
  month: Month;
  /** Lançamento em edição; ausente significa criação. */
  transaction?: Transaction;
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
// Na edição (tarefa 5.8) reaproveita o mesmo formulário, com o tipo travado:
// não é possível trocar Despesa por Receita (a API rejeita com 400).
export default function TransactionSheet({
  month,
  transaction,
  onClose,
  onSaved,
}: TransactionSheetProps) {
  const editando = transaction !== undefined;

  const [tipo, setTipo] = useState<Tipo>(transaction?.type ?? 'DESPESA');
  const [nome, setNome] = useState(transaction?.name ?? '');
  const [valorCents, setValorCents] = useState(transaction?.amountCents ?? 0);
  const [categoriaId, setCategoriaId] = useState<string | null>(
    transaction?.category?.id ?? null,
  );
  const [categorias, setCategorias] = useState<Category[] | null>(null);
  const [detalhesAbertos, setDetalhesAbertos] = useState(editando);
  const [dia, setDia] = useState(() =>
    String(transaction?.day ?? diaPadrao(month)),
  );
  const [formaPagamento, setFormaPagamento] = useState('');
  const [status, setStatus] = useState<Status>(
    transaction?.status ?? 'PENDENTE',
  );
  const [fixo, setFixo] = useState(transaction?.isFixed ?? false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Medição do lançamento rápido (tarefa 6.3): só a criação conta, a edição
  // não é lançamento rápido. O horário de abertura é fixado uma única vez.
  const aberturaMsRef = useRef<number | null>(null);
  const medicaoRef = useRef({ aberto: false, salvo: false });

  useEffect(() => {
    if (editando || medicaoRef.current.aberto) {
      return;
    }
    medicaoRef.current.aberto = true;
    aberturaMsRef.current = Date.now();
    trackEvent('quickEntryOpened');
  }, [editando]);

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

  function falha(resStatus: number, body: ApiErrorBody | null): void {
    setErro(body?.error?.message ?? `Falha ao salvar (HTTP ${resStatus}).`);
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!salvavel || salvando) {
      return;
    }
    const nomeLimpo = nome.trim();
    if (nomeLimpo === '') {
      setErro('Informe o nome do lançamento.');
      return;
    }
    setErro(null);
    setSalvando(true);
    try {
      if (editando) {
        // A edição vai num único PUT. O tipo não é enviado (é imutável).
        // A forma de pagamento só é enviada se escolhida: o GET de
        // lançamentos não a devolve, então não dá para exibir a atual.
        const corpo = {
          amountCents: valorCents,
          day: Number(dia),
          status,
          isFixed: fixo,
          name: nomeLimpo,
          ...(tipo === 'DESPESA' && categoriaId !== null
            ? { categoryId: categoriaId }
            : {}),
          ...(tipo === 'DESPESA' && formaPagamento !== ''
            ? { paymentMethod: formaPagamento }
            : {}),
        };
        const res = await apiFetch(
          `/api/v1/transactions/${transaction.id}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(corpo),
          },
        );
        if (res.status !== 200) {
          falha(res.status, (await res.json().catch(() => null)) as ApiErrorBody | null);
          return;
        }
        onSaved();
        return;
      }

      const corpo = {
        type: tipo,
        amountCents: valorCents,
        day: Number(dia),
        name: nomeLimpo,
        ...(tipo === 'DESPESA' && categoriaId !== null
          ? { categoryId: categoriaId }
          : {}),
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
        falha(res.status, (await res.json().catch(() => null)) as ApiErrorBody | null);
        return;
      }

      // Medição (tarefa 6.3): o lançamento foi salvo. O evento não é esperado
      // e vai antes do ajuste opcional de Status, para não atrasar nada.
      medicaoRef.current.salvo = true;
      if (aberturaMsRef.current !== null) {
        trackEvent('quickEntrySaved', Date.now() - aberturaMsRef.current);
      }

      // A criação pela API é sempre PENDENTE; para "Pago" o status é
      // atualizado logo em seguida pela própria API.
      if (status === 'PAGO') {
        const criado = (await res.json()) as { data: { id: string } };
        const resStatus = await apiFetch(
          `/api/v1/transactions/${criado.data.id}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'PAGO' }),
          },
        );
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

  // Fechar sem salvar conta como abandono — só na criação, que é o fluxo
  // medido. Se o lançamento já foi salvo, fechar não gera evento.
  function fechar() {
    if (!editando && !medicaoRef.current.salvo) {
      trackEvent('quickEntryAbandoned');
    }
    onClose();
  }

  return (
    <div className="sheet-backdrop" onClick={fechar}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={editando ? 'Editar movimentação' : 'Nova movimentação'}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet__header">
          <h2>{editando ? 'Editar movimentação' : 'Nova movimentação'}</h2>
          <button type="button" onClick={fechar} aria-label="Fechar">
            ×
          </button>
        </header>
        <form onSubmit={salvar}>
          {editando ? (
            <p className="sheet__tipo-fixo">
              {tipo === 'DESPESA' ? 'Despesa' : 'Receita'}
            </p>
          ) : (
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
          )}

          <label>
            Nome
            <input
              type="text"
              value={nome}
              maxLength={50}
              onChange={(evento) => setNome(evento.target.value)}
            />
          </label>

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
