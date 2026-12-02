import { describe, expect, it } from 'vitest';
import { digitsToCents, formatCents } from './money';

// Utilitários de dinheiro: formatação em BRL e digitação em centavos.
describe('formatCents', () => {
  it('formata centavos em reais com vírgula e ponto de milhar', () => {
    expect(formatCents(0)).toBe('R$ 0,00');
    expect(formatCents(5)).toBe('R$ 0,05');
    expect(formatCents(99)).toBe('R$ 0,99');
    expect(formatCents(100)).toBe('R$ 1,00');
    expect(formatCents(1590)).toBe('R$ 15,90');
    expect(formatCents(123456)).toBe('R$ 1.234,56');
    expect(formatCents(100000000)).toBe('R$ 1.000.000,00');
  });

  it('formata valores negativos', () => {
    expect(formatCents(-5)).toBe('-R$ 0,05');
    expect(formatCents(-123456)).toBe('-R$ 1.234,56');
  });
});

describe('digitsToCents', () => {
  it('interpreta os dígitos da direita para a esquerda', () => {
    expect(digitsToCents('1')).toBe(1);
    expect(digitsToCents('12')).toBe(12);
    expect(digitsToCents('123')).toBe(123);
    expect(digitsToCents('1590')).toBe(1590);
  });

  it('ignora caracteres que não são dígitos', () => {
    expect(digitsToCents('R$ 1,23')).toBe(123);
    expect(digitsToCents('R$ 1.234,56')).toBe(123456);
  });

  it('trata vazio e zeros à esquerda como zero ou valor simples', () => {
    expect(digitsToCents('')).toBe(0);
    expect(digitsToCents('0')).toBe(0);
    expect(digitsToCents('000')).toBe(0);
    expect(digitsToCents('00123')).toBe(123);
  });
});
