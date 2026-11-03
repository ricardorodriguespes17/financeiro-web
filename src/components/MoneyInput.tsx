import { digitsToCents, formatCents } from '../lib/money';

interface MoneyInputProps {
  /** Valor atual em centavos (inteiro). */
  valueCents: number;
  onChange: (cents: number) => void;
  id?: string;
  autoFocus?: boolean;
  disabled?: boolean;
}

// Campo de valor em reais: o usuário digita só números e o valor preenche
// da direita para a esquerda (1, 2, 3 resulta em R$ 0,01, R$ 0,12, R$ 1,23).
// O valor interno é sempre inteiro em centavos.
export default function MoneyInput({
  valueCents,
  onChange,
  id,
  autoFocus,
  disabled,
}: MoneyInputProps) {
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={formatCents(valueCents)}
      onChange={(event) => onChange(digitsToCents(event.target.value))}
      autoFocus={autoFocus}
      disabled={disabled}
    />
  );
}
