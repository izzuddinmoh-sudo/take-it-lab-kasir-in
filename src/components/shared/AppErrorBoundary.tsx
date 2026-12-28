import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

/**
 * Pengaman tampilan tingkat atas agar error tak terduga tidak pernah
 * memunculkan layar hitam atau putih kosong.
 */
export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled application error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh bg-canvas text-ink flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-3xl border border-line/80 bg-surface p-7 text-center shadow-card space-y-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">
            TAKE IT LAB
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Terjadi kendala tampilan
          </h1>
          <p className="text-sm text-muted leading-relaxed">
            Tenang, data tersimpan tetap aman. Muat ulang halaman untuk melanjutkan
            penggunaan aplikasi.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-pandan px-6 py-2.5 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Muat Ulang Halaman</span>
          </button>
        </div>
      </div>
    );
  }
}
