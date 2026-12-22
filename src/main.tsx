import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CsmAuthProvider } from './contexts/CsmAuthContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <CsmAuthProvider>
      <App />
    </CsmAuthProvider>
  </ErrorBoundary>
);
