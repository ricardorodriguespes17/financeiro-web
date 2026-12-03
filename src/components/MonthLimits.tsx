import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import MoneyInput from './MoneyInput';
import type { Month } from './MonthNavigator';

interface Category {
  id: string;
  name: string;
}

interface LinhaLimite {
  id: string;
  name: string;
  /** Valor exibido/editado no campo, em centavos. */
  limitCents: number;
  /** Último valor confirmado pela API, para não salvar sem mudança. */
  salvoCents: number;
}

type StatusLinha = 'salvando' | 'salvo' | { erro: string };

interface MonthLimitsProps {
  month: Month;
  /** Avisa o pai que um Limite foi salvo, para o resumo recarregar. */
  onSaved: () => void;
}

type Estado =
  | { situacao: 'carregando' }
  | { situacao: 'pronto'; linhas: LinhaLimite[] }
  | { situacao: 'erro' };

interface ResumoResposta {
  data: {
    categorias: Record<string, { limit_cents: number | null }>;
  };
}

// Edição dos Limites do mês (tarefa 7.4): uma linha por Categoria, com o
// mesmo campo de valor em BRL do lançamento rápido. Cada alteração é salva
// ao sair do campo (via 7.1) e o resumo do mês é atualizado sem recarregar.
export default function MonthLimits({ month, onSaved }: MonthLimitsProps) {
  const [estado, setEstado] = useState<Estado>({ situacao: 'carregando' });
  const [status, setStatus] = useState<Record<string, StatusLinha>>({});
  const salvandoRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    setEstado({ situacao: 'carregando' });

    async function carregar() {
      try {
        const [resCategorias, resResumo] = await Promise.all([
          apiFetch('/api/v1/categories'),
          apiFetch(`/api/v1/months/${month.year}/${month.month}/resumo`),
        ]);
        if (resCategorias.status !== 200 || resResumo.status !== 200) {
          throw new Error(`HTTP ${resCategorias.status}/${resResumo.status}`);
        }
        const categorias = (await resCategorias.json()) as { data: Category[] };
        const resumo = (await resResumo.json()) as ResumoResposta;
        if (!active) {
          return;
        }
        setEstado({
          situacao: 'pronto',
          linhas: categorias.data.map((categoria) => {
            const limite = resumo.data.categorias[categoria.name]?.limit_cents ?? 0;
            return {
              id: categoria.id,
              name: categoria.name,
              limitCents: limite,
              salvoCents: limite,
            };
          }),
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
  }, [month.year, month.month]);

  function alterar(id: string, limitCents: number) {
    setEstado((atual) =>
      atual.situacao === 'pronto'
        ? {
            situacao: 'pronto',
            linhas: atual.linhas.map((linha) =>
              linha.id === id ? { ...linha, limitCents } : linha,
            ),
          }
        : atual,
    );
    // Ao editar de novo, some o "Salvo"/erro anterior.
    setStatus((anterior) => {
      const copia = { ...anterior };
      delete copia[id];
      return copia;
    });
  }

  async function salvar(linha: LinhaLimite) {
    if (linha.limitCents === linha.salvoCents || salvandoRef.current.has(linha.id)) {
      return;
    }
    salvandoRef.current.add(linha.id);
    setStatus((anterior) => ({ ...anterior, [linha.id]: 'salvando' }));
    const valorEnviado = linha.limitCents;
    try {
      const res = await apiFetch(
        `/api/v1/months/${month.year}/${month.month}/limits/${linha.id}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ limitCents: valorEnviado }),
        },
      );
      if (res.status !== 200) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setStatus((anterior) => ({
          ...anterior,
          [linha.id]: {
            erro:
              body?.error?.message ??
              `Não foi possível salvar o limite (HTTP ${res.status}).`,
          },
        }));
        return;
      }
      setEstado((atual) =>
        atual.situacao === 'pronto'
          ? {
              situacao: 'pronto',
              linhas: atual.linhas.map((atualLinha) =>
                atualLinha.id === linha.id
                  ? { ...atualLinha, salvoCents: valorEnviado }
                  : atualLinha,
              ),
            }
          : atual,
      );
      setStatus((anterior) => ({ ...anterior, [linha.id]: 'salvo' }));
      onSaved();
    } catch {
      setStatus((anterior) => ({
        ...anterior,
        [linha.id]: { erro: 'Não foi possível conectar à API.' },
      }));
    } finally {
      salvandoRef.current.delete(linha.id);
    }
  }

  return (
    <section className="limites" aria-label="Limites do mês">
      <h2>Limites do mês</h2>
      {estado.situacao === 'carregando' && <p>Carregando limites…</p>}
      {estado.situacao === 'erro' && (
        <p role="alert">
          Não foi possível carregar os limites. Verifique a conexão e tente
          novamente.
        </p>
      )}
      {estado.situacao === 'pronto' && (
        <ul className="limites__lista">
          {estado.linhas.map((linha) => {
            const statusLinha = status[linha.id];
            return (
              <li
                key={linha.id}
                className="limites__linha"
                onBlur={() => salvar(linha)}
              >
                <label>
                  {linha.name}
                  <MoneyInput
                    valueCents={linha.limitCents}
                    onChange={(cents) => alterar(linha.id, cents)}
                  />
                </label>
                {statusLinha === 'salvando' && (
                  <span className="limites__status">Salvando…</span>
                )}
                {statusLinha === 'salvo' && (
                  <span className="limites__status">Salvo</span>
                )}
                {typeof statusLinha === 'object' && (
                  <span className="limites__status" role="alert">
                    {statusLinha.erro}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
