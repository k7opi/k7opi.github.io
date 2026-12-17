import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AuthProvider } from './contexts/AuthContext';
import { CatalogProvider } from './contexts/CatalogContext';
import { MvProvider } from './contexts/MvContext';
import { PlayerProvider } from './contexts/PlayerContext';
import { ToastProvider } from './contexts/ToastContext';
import './styles/index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

createRoot(rootElement).render(
  <ToastProvider>
    <CatalogProvider>
      <AuthProvider>
        <PlayerProvider>
          <MvProvider>
            <App />
          </MvProvider>
        </PlayerProvider>
      </AuthProvider>
    </CatalogProvider>
  </ToastProvider>,
);
