import {Component, ErrorInfo, ReactNode} from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let parsedMessage = error.message;
    try {
      const json = JSON.parse(error.message);
      if (json && typeof json.error === 'string') {
        parsedMessage = `${json.error} (${json.operationType ?? 'operação'} em ${
          json.path ?? 'Firestore'
        })`;
      }
    } catch {
      // Plain error message
    }

    const isQuotaError = parsedMessage.toLowerCase().includes('quota exceeded');

    return {
      hasError: true,
      errorMessage: parsedMessage,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({hasError: false, errorMessage: '', isQuotaError: false});
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F9F8F5] text-[#171614] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-[#E6E3DC] bg-white p-8 space-y-5">
            <div className="w-11 h-11 rounded-full bg-[#FEF3EE] text-[#9A3412] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-2xl font-medium text-[#171614]">
                {this.state.isQuotaError
                  ? 'Limite diário do Firebase atingido'
                  : 'Algo interrompeu a conexão com o banco'}
              </h1>
              <p className="text-sm text-[#5C5953] leading-relaxed">
                {this.state.isQuotaError
                  ? 'A cota gratuita diária do Firestore foi excedida. Ela é renovada automaticamente à meia-noite (horário do Pacífico).'
                  : 'Ocorreu um erro de permissão ou conexão ao acessar o Firebase Firestore.'}
              </p>
              {this.state.errorMessage && (
                <p className="font-mono text-xs text-[#78746C] bg-[#F9F8F5] border border-[#ECEAE3] rounded-xl p-3 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#144D3A] text-white text-sm font-medium hover:bg-[#0F3D2E] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
