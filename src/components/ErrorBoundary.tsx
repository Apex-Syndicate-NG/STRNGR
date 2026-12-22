import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { formatReadableFirestoreError } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: formatReadableFirestoreError(error) };
  }

  componentDidCatch(error: Error): void {
    console.error('STRNGR UI Boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#080812] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full strngr-card rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center mx-auto mb-4">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold text-white mb-2">Something interrupted your session</h1>
            <p className="text-sm text-slate-400 mb-6 leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl strngr-gradient-btn text-white text-sm font-semibold transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload STRNGR
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
