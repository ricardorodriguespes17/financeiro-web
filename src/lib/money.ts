// Utilitários de dinheiro.
// Todo valor trafega e é calculado como inteiro em centavos; só vira texto
// em BRL na exibição. Nunca usar float para dinheiro.

// Formata centavos em BRL: 123456 vira "R$ 1.234,56".
export function formatCents(cents: number): string {
  const total = Math.trunc(cents);
  const negative = total < 0;
  const absolute = Math.abs(total);

  const reais = Math.floor(absolute / 100);
  const centavos = absolute % 100;

  const reaisText = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavosText = String(centavos).padStart(2, '0');

  return `${negative ? '-' : ''}R$ ${reaisText},${centavosText}`;
}

// Converte o que foi digitado no campo em centavos. Só os dígitos contam,
// então o valor preenche da direita para a esquerda: "1" vira 1 centavo,
// "12" vira 12 centavos, "123" vira 123 centavos.
export function digitsToCents(digits: string): number {
  const onlyDigits = digits.replace(/\D/g, '');
  if (onlyDigits === '') {
    return 0;
  }

  // Zeros à esquerda não mudam o valor e evitam números gigantes.
  const significant = onlyDigits.replace(/^0+(?=\d)/, '');
  return Number.parseInt(significant, 10);
}
