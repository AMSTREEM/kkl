import React from 'react';
import { RefreshCw, ArrowLeft, Compass } from 'lucide-react';
import { getSafeErrorCopy } from '../core/feedback';

interface ErrorBoundaryState {
  hasError: boolean;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onGoOverview?: () => void;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('FORMA app boundary caught:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const copy = getSafeErrorCopy('render_error');
      return (
        <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-5 sm:p-8">
          <div className="max-w-md w-full rounded-2xl border border-rule bg-surface p-7 sm:p-8">
            <div className="flex items-center gap-2.5 text-ink-muted">
              <Compass size={16} strokeWidth={1.6} aria-hidden="true" />
              <span className="font-display text-xs tracking-[0.2em] uppercase">FORMA</span>
              <span className="font-mono text-[10px] tracking-[0.08em] text-ink-muted uppercase">by Amstreem</span>
            </div>
            <h1 className="mt-5 font-display text-2xl sm:text-[28px] font-medium tracking-tight text-ink leading-tight text-balance">
              {copy.title}
            </h1>
            <p className="mt-3 text-sm text-ink-secondary leading-relaxed">
              {copy.body}
            </p>
            <div className="mt-7 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={this.handleReset}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-accent text-accent-ink rounded-lg hover:bg-accent-hover transition-colors cursor-pointer"
              >
                <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
                Try again
              </button>
              {this.props.onGoOverview ? (
                <button
                  type="button"
                  onClick={() => {
                    this.setState({ hasError: false });
                    this.props.onGoOverview?.();
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-rule bg-canvas text-ink rounded-lg hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <ArrowLeft size={15} strokeWidth={1.75} aria-hidden="true" />
                  Return to Overview
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-rule bg-canvas text-ink rounded-lg hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  Reload FORMA
                </button>
              )}
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

interface DestinationErrorBoundaryProps {
  children: React.ReactNode;
  destinationLabel: string;
  onGoOverview?: () => void;
}

export class DestinationErrorBoundary extends React.Component<
  DestinationErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: DestinationErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`FORMA destination boundary (${this.props.destinationLabel}):`, error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section
          aria-live="polite"
          className="mx-auto max-w-xl my-10 rounded-2xl border border-rule bg-surface p-6 sm:p-8"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
            {this.props.destinationLabel}
          </p>
          <h2 className="mt-2 font-display text-xl sm:text-2xl font-medium tracking-tight text-ink">
            This destination paused unexpectedly
          </h2>
          <p className="mt-2.5 text-sm text-ink-secondary leading-relaxed">
            The rest of your workspace is running normally and your saved records remain intact.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false })}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-accent text-accent-ink rounded-lg hover:bg-accent-hover transition-colors cursor-pointer"
            >
              <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
              Try again
            </button>
            {this.props.onGoOverview && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false });
                  this.props.onGoOverview?.();
                }}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium border border-rule bg-canvas text-ink rounded-lg hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                Return to Overview
              </button>
            )}
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}
