import {ATELIER_HERO_IMAGE} from '../data/environments';
import {AppMode} from '../types';
import {ResilientImage} from './ResilientImage';

interface AuthGateProps {
  mode: AppMode;
  onSignIn: () => void;
  isSigningIn: boolean;
  errorMessage: string | null;
}

export function AuthGate({
  mode,
  onSignIn,
  isSigningIn,
  errorMessage,
}: AuthGateProps) {
  const isGestao = mode === 'gestao';

  return (
    <div className="min-h-screen bg-[#F9F8F5] text-[#171614] flex flex-col">
      <header className="border-b border-[#E6E3DC] bg-[#F9F8F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <span className="font-serif text-2xl font-medium tracking-tight text-[#171614] whitespace-nowrap shrink-0">
            {isGestao ? 'Caçambaria Gestão' : 'Caçambaria'}
          </span>
          <span className="text-xs text-[#5C5953] whitespace-nowrap">
            {isGestao ? 'Painel exclusivo da equipe' : 'Recepção do atelier'}
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 relative overflow-hidden rounded-2xl border border-[#E6E3DC] bg-[#171614] min-h-[260px] lg:min-h-[520px]">
            <ResilientImage
              src={ATELIER_HERO_IMAGE}
              alt="Pátio cultural da Caçambaria"
              title="Caçambaria"
              className="absolute inset-0 w-full h-full object-cover opacity-80"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#141311]/90 via-[#141311]/45 to-transparent"
            />
            <div className="relative z-10 h-full p-6 sm:p-8 flex flex-col justify-end text-white space-y-2">
              <p className="text-xs uppercase tracking-[0.16em] text-[#E6DFD1]/85">
                Atelier e Casa Cultural
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium leading-tight">
                {isGestao
                  ? 'Gestão da Caçambaria'
                  : 'Bem-vindo à Caçambaria'}
              </h2>
              <p className="text-sm text-[#E6E3DC]/90 max-w-md leading-relaxed">
                Biblioteca Eu Passarinho · Cinema na Laje · Estúdio Wilson
                Moraes · Passarinhando Café
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[#E6E3DC] bg-white p-6 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs text-[#5C5953]">
                {isGestao
                  ? 'Acesso restrito · Administração'
                  : 'Check-in de visitantes'}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#171614] leading-[1.15]">
                {isGestao
                  ? 'Entre com a conta autorizada da Caçambaria'
                  : 'Entre com sua conta Google para registrar sua visita'}
              </h1>
              <p className="text-[15px] text-[#5C5953] leading-relaxed">
                {isGestao
                  ? 'Acompanhe o ranking de ambientes, os maiores frequentadores por período, os cadastros de contatos, o cartaz com QR Code e a exportação em planilha.'
                  : 'Em poucos segundos você confirma seu cadastro ou se cadastra pela primeira vez e escolhe qual espaço da casa veio visitar hoje.'}
              </p>
            </div>

            <div className="space-y-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="w-full min-h-[54px] px-5 py-3 rounded-xl border border-[#D4CFC4] bg-white hover:bg-[#FAF9F6] hover:border-[#144D3A] disabled:opacity-60 active:scale-[0.99] transition-all flex items-center justify-center gap-3 text-[15px] font-semibold text-[#171614] shadow-xs cursor-pointer"
              >
                <svg
                  className="w-5 h-5 shrink-0"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>
                  {isSigningIn ? 'Conectando...' : 'Entrar com Google'}
                </span>
              </button>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#9A3412]/25 bg-[#FEF3EE] p-3.5 text-xs text-[#7C2D12]"
                >
                  {errorMessage}
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-[#ECEAE3] text-xs text-[#78746C] leading-relaxed">
              {isGestao
                ? 'Conectado ao mesmo banco Firebase do aplicativo de check-in dos frequentadores.'
                : 'Seus dados ficam protegidos e são usados apenas para registrar sua visita e enviar novidades culturais da casa.'}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
