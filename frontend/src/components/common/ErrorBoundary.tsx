import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen bg-[#F5F3EE] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FFFFFF] border border-[#E2E0D9] rounded-2xl p-8 text-center shadow-elevated">
            <div className="w-14 h-14 mx-auto mb-5 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center text-[#252525]">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <h2 className="text-xl font-bold text-[#252525] mb-2">Something went wrong</h2>
            <p className="text-sm text-[#686761] mb-6 leading-relaxed">
              We encountered an unexpected display issue. Please reload the page to continue.
            </p>

            {this.state.error && (
              <div className="mb-6 p-3 bg-[#FAF9F6] rounded-xl border border-[#E2E0D9] text-left overflow-auto max-h-24">
                <p className="text-xs font-mono text-[#686761]">
                  {this.state.error.message || 'Unknown render error'}
                </p>
              </div>
            )}

            <div className="flex gap-3 justify-center">
              <button
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#252525] text-[#FFFFFF] font-semibold text-sm hover:bg-[#3A3936] transition-all duration-150"
              >
                <RefreshCw className="w-4 h-4" />
                Reload Page
              </button>
              <button
                onClick={() => {
                  this.setState({ hasError: false });
                  window.location.href = '/';
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] text-[#252525] font-medium text-sm hover:bg-[#EAE8E1] transition-all duration-150"
              >
                <Home className="w-4 h-4" />
                Go to Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
