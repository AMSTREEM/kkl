import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error interrupted this view.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('FORMA ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-rule bg-surface p-8 rounded-md">
            <h1 className="font-display text-2xl font-medium tracking-tight text-ink">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-ink-secondary leading-relaxed">
              FORMA encountered an unexpected problem while rendering this screen. Your saved data has not been discarded.
            </p>
            <p className="mt-3 text-xs font-mono text-danger break-words bg-surface-muted p-3 rounded border border-rule">
              {this.state.message.slice(0, 240)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-4 py-2 text-sm font-medium bg-accent text-accent-ink rounded hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Reload application
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
