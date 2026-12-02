import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import MoneyInput from './MoneyInput';

// Campo de valor usado na folha de lançamento: digita em centavos e exibe BRL.
function CampoDeTeste() {
  const [valorCents, setValorCents] = useState(0);
  return (
    <>
      <MoneyInput valueCents={valorCents} onChange={setValorCents} />
      <p>centavos: {valorCents}</p>
    </>
  );
}

describe('MoneyInput', () => {
  it('digita da direita para a esquerda e entrega o valor em centavos', async () => {
    const user = userEvent.setup();
    render(<CampoDeTeste />);

    const campo = screen.getByRole('textbox');
    expect(campo).toHaveValue('R$ 0,00');

    await user.type(campo, '123');
    expect(campo).toHaveValue('R$ 1,23');
    expect(screen.getByText('centavos: 123')).toBeInTheDocument();

    await user.type(campo, '4');
    expect(campo).toHaveValue('R$ 12,34');
    expect(screen.getByText('centavos: 1234')).toBeInTheDocument();
  });

  it('volta para zero quando o campo é apagado', async () => {
    const user = userEvent.setup();
    render(<CampoDeTeste />);

    const campo = screen.getByRole('textbox');
    await user.type(campo, '10');
    expect(campo).toHaveValue('R$ 0,10');

    await user.clear(campo);
    expect(campo).toHaveValue('R$ 0,00');
    expect(screen.getByText('centavos: 0')).toBeInTheDocument();
  });
});
