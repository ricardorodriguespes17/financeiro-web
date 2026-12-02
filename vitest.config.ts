import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Configuração dos testes automatizados (tarefa 5.10). O build/dev server
// continuam definidos em vite.config.ts; aqui só existe o ambiente de teste.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
