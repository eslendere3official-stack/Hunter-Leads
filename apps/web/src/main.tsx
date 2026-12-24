import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthFlow } from './components/AuthFlow';
import './styles.css';
import './auth.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('No se encontró el elemento raíz de la aplicación.');
}

createRoot(rootElement).render(
  <StrictMode>
    <AuthFlow />
  </StrictMode>,
);
