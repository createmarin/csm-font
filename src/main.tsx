import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CsmAuthProvider } from './contexts/CsmAuthContext.tsx';
import './index.css';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <CsmAuthProvider>
      <App />
    </CsmAuthProvider>
  </ErrorBoundary>
);
