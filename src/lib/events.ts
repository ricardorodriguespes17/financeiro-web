import { apiFetch } from './api';

// Medição de uso do lançamento rápido (tarefa 6.3).
// Só o tipo do evento e a duração são enviados: nunca valor, Categoria,
// descrição ou qualquer outro dado financeiro.
export type EventType =
  | 'quickEntryOpened'
  | 'quickEntrySaved'
  | 'quickEntryAbandoned';

// Envia o evento sem esperar a resposta: a tela e o salvamento do lançamento
// não dependem da medição. Qualquer falha é ignorada de propósito — o evento
// nunca vira erro para o usuário nem atrasa o lançamento.
export function trackEvent(type: EventType, durationMs?: number): void {
  const corpo = durationMs === undefined ? { type } : { type, durationMs };
  apiFetch('/api/v1/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  }).catch(() => {
    // Ignorado: falha de medição não afeta o lançamento.
  });
}
