import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface PdfViewerErrorBoundaryProps {
  children: React.ReactNode;
  fileName?: string;
  onRetry?: () => void;
}

interface PdfViewerErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class PdfViewerErrorBoundary extends React.Component<
  PdfViewerErrorBoundaryProps,
  PdfViewerErrorBoundaryState
> {
  constructor(props: PdfViewerErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): PdfViewerErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred while rendering this PDF.',
    };
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onRetry?.();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#141416] p-6 text-zinc-200">
          <div className="flex max-w-md flex-col items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900/90 p-6 text-center shadow-xl">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/15 text-red-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-sm font-semibold text-zinc-100">Unable to display PDF</h3>
              {this.props.fileName && (
                <p className="truncate text-xs text-zinc-400">{this.props.fileName}</p>
              )}
              <p className="text-xs leading-relaxed text-zinc-400">{this.state.errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
