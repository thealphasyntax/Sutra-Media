import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected rendering error',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('SUTRA Runtime ErrorBoundary caught:', error, errorInfo);
  }

  private handleRecover = () => {
    try {
      localStorage.removeItem('sutra_workspace_v1');
      localStorage.removeItem('sutra_boards_v2');
    } catch {}
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#F3F1EC] text-[#141412] p-6">
          <div className="max-w-md w-full bg-white border border-[#DCD8CE] rounded-xl p-6 shadow-lg">
            <div className="flex items-center gap-2.5 text-[#E64815] mb-3">
              <AlertTriangle className="w-5 h-5" />
              <span className="font-mono-tech text-xs font-semibold uppercase tracking-wider">
                Surface Fault Recovered
              </span>
            </div>
            <h1 className="text-lg font-bold mb-2">Workspace encountered an unexpected state</h1>
            <p className="text-sm text-[#6F6D66] mb-4 font-mono-tech break-words">
              {this.state.errorMessage}
            </p>
            <button
              onClick={this.handleRecover}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#141412] text-white text-sm font-medium hover:bg-[#E64815] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset to Clean State & Reload</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
