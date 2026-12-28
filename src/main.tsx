import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/shared/AppErrorBoundary.tsx';
import './index.css';

const gmpWindow = window as unknown as {
  gm_authFailure?: () => void;
  __gmpQuotaExceeded?: boolean;
};

const notifyGmpQuotaExceeded = () => {
  gmpWindow.__gmpQuotaExceeded = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

gmpWindow.gm_authFailure = notifyGmpQuotaExceeded;

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((arg) => String(arg)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    notifyGmpQuotaExceeded();
  }
};

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
