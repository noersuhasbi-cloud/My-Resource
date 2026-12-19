/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('[GroceMart UI ErrorBoundary]', error, errorInfo);
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#EEF2F0] dark:bg-[#090A0F] text-[#18221D] dark:text-slate-100 font-sans">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#12141C] border border-gray-200 dark:border-slate-800 shadow-lg p-6 space-y-4">
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
                Something went wrong
              </h1>
              <p className="text-sm text-gray-600 dark:text-slate-400">
                The workspace encountered an unexpected error. Your saved server data is safe.
              </p>
            </div>
            {this.state.errorMessage && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-800 dark:text-rose-200 font-mono break-words">
                {this.state.errorMessage}
              </div>
            )}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleRetry}
                className="flex-1 h-10 rounded-lg bg-[#0F4C3A] hover:bg-[#0b382b] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="h-10 px-4 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-[#090A0F] text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
