import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { DarkModeProvider } from './context/DarkModeContext';
import { ThemeProvider } from './context/ThemeContext';
import { PrintProvider } from './context/PrintContext';
import { UniversalPrintPortal } from './components/UniversalPrintPortal';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { ThemeSkeletonOverlay } from './components/ThemeSkeletonOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <DarkModeProvider>
      <ThemeProvider>
        <PrintProvider>
          <App />
          <PrintPreviewModal />
          <UniversalPrintPortal />
        </PrintProvider>
        <ThemeSkeletonOverlay />
      </ThemeProvider>
    </DarkModeProvider>
  </ErrorBoundary>
);
