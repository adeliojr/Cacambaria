import {FormEvent, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Search,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  ATELIER_HERO_IMAGE,
  ENVIRONMENTS,
  LGPD_NOTICE_TEXT,
  OTHER_ACTIVITY_SUGGESTIONS,
} from '../data/environments';
import {DirectoryVisitor, EnvironmentId, VisitRecord, Visitor} from '../types';
import {
  captureCurrentDateTime,
  formatCPF,
  formatWhatsApp,
  getFirstName,
  isValidCPF,
  isValidEmail,
  onlyDigits,
} from '../utils/formatters';
import {ResilientImage} from './ResilientImage';

type CheckInStep = 'question' | 'register' | 'search' | 'environment' | 'done';

interface CheckInFlowProps {
  onSearchDirectory: (query: string) => Promise<DirectoryVisitor[]>;
  onFindDuplicate: (
    cpf: string,
    whatsapp: string
  ) => Promise<DirectoryVisitor | null>;
  onRegisterVisitor: (
    data: Omit<Visitor, 'id' | 'createdAt' | 'lgpdAcceptedAt'>
  ) => Promise<DirectoryVisitor>;
  onRecordVisit: (
    visitor: DirectoryVisitor,
    environmentId: EnvironmentId,
    otherDetail?: string
  ) => Promise<VisitRecord>;
}

export function CheckInFlow({
  onSearchDirectory,
  onFindDuplicate,
  onRegisterVisitor,
  onRecordVisit,
}: CheckInFlowProps) {
  const [step, setStep] = useState<CheckInStep>('question');
  const [activeVisitor, setActiveVisitor] = useState<DirectoryVisitor | null>(
    null
  );
  const [completedVisit, setCompletedVisit] = useState<VisitRecord | null>(null);

  // Live clock for automatic date/time display
  const [nowClock, setNowClock] = useState(() => captureCurrentDateTime());

  // Scenario 1 (Registration) state
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [cpf, setCpf] = useState('');
  const [city, setCity] = useState('');
  const [email, setEmail] = useState('');
  const [lgpdAccepted, setLgpdAccepted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [existingMatch, setExistingMatch] = useState<DirectoryVisitor | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Scenario 2 (Broad Search) state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DirectoryVisitor[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Environment selection state
  const [selectedEnv, setSelectedEnv] = useState<EnvironmentId | null>(null);
  const [otherDetail, setOtherDetail] = useState('');
  const [envError, setEnvError] = useState<string | null>(null);
  const otherInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowClock(captureCurrentDateTime());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (step === 'search') {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [step]);

  useEffect(() => {
    if (selectedEnv === 'outros') {
      window.setTimeout(() => otherInputRef.current?.focus(), 60);
    }
  }, [selectedEnv]);

  // Debounced broad Firestore directory lookup (quota-efficient, zero raw PII)
  useEffect(() => {
    if (step !== 'search') return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      setHasSearched(false);
      setSearchError(null);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      try {
        const matches = await onSearchDirectory(trimmed);
        if (!cancelled) {
          setSearchResults(matches);
          setHasSearched(true);
        }
      } catch {
        if (!cancelled) {
          setSearchError(
            'Não foi possível consultar os cadastros agora. Tente novamente em instantes.'
          );
          setSearchResults([]);
          setHasSearched(true);
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, step, onSearchDirectory]);

  const resetAll = () => {
    setStep('question');
    setActiveVisitor(null);
    setCompletedVisit(null);
    setFullName('');
    setWhatsapp('');
    setCpf('');
    setCity('');
    setEmail('');
    setLgpdAccepted(false);
    setFormError(null);
    setExistingMatch(null);
    setSearchQuery('');
    setSearchResults([]);
    setHasSearched(false);
    setSearchError(null);
    setSelectedEnv(null);
    setOtherDetail('');
    setEnvError(null);
  };

  const prefillRegisterFromSearch = () => {
    const q = searchQuery.trim();
    const digits = onlyDigits(q);
    setFormError(null);
    setExistingMatch(null);
    setFullName('');
    setWhatsapp('');
    setCpf('');
    setEmail('');
    if (q.includes('@')) {
      setEmail(q);
    } else if (digits.length === 11 && isValidCPF(digits)) {
      setCpf(formatCPF(digits));
    } else if (digits.length >= 8) {
      setWhatsapp(formatWhatsApp(digits));
    } else if (q.length > 0) {
      setFullName(q);
    }
    setStep('register');
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setExistingMatch(null);

    const trimmedName = fullName.trim();
    const phoneDigits = onlyDigits(whatsapp);
    const cpfDigits = onlyDigits(cpf);
    const trimmedCity = city.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 3) {
      setFormError('Informe seu nome completo.');
      return;
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 11) {
      setFormError('Informe um número de WhatsApp válido com DDD.');
      return;
    }
    if (!isValidCPF(cpfDigits)) {
      setFormError('Verifique os números do CPF informado.');
      return;
    }
    if (trimmedCity.length < 2) {
      setFormError('Informe a sua cidade.');
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setFormError('Informe um endereço de e-mail válido.');
      return;
    }
    if (!lgpdAccepted) {
      setFormError(
        'Para concluir o cadastro, confirme que concorda com o uso dos seus dados abaixo.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const duplicate = await onFindDuplicate(cpfDigits, phoneDigits);
      if (duplicate) {
        setExistingMatch(duplicate);
        setFormError(
          'Encontramos um cadastro existente com este CPF ou WhatsApp. Você pode continuar direto para os ambientes.'
        );
        return;
      }

      const created = await onRegisterVisitor({
        fullName: trimmedName,
        whatsapp: formatWhatsApp(phoneDigits),
        cpf: formatCPF(cpfDigits),
        city: trimmedCity,
        email: trimmedEmail.toLowerCase(),
        lgpdAccepted: true,
      });
      setActiveVisitor(created);
      setStep('environment');
    } catch {
      setFormError(
        'Não foi possível salvar seu cadastro agora. Verifique sua conexão e tente novamente.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectReturningVisitor = (visitor: DirectoryVisitor) => {
    setActiveVisitor(visitor);
    setSelectedEnv(null);
    setOtherDetail('');
    setEnvError(null);
    setStep('environment');
  };

  const handleConfirmVisit = async () => {
    if (!activeVisitor) return;
    setEnvError(null);

    if (!selectedEnv) {
      setEnvError('Selecione qual ambiente da Caçambaria você veio visitar.');
      return;
    }

    if (selectedEnv === 'outros' && otherDetail.trim().length < 2) {
      setEnvError(
        'Conte brevemente o que você veio fazer hoje (oficina, feira, serviço ou conversa).'
      );
      otherInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const recorded = await onRecordVisit(
        activeVisitor,
        selectedEnv,
        selectedEnv === 'outros' ? otherDetail.trim() : undefined
      );
      setCompletedVisit(recorded);
      setStep('done');
    } catch {
      setEnvError(
        'Não foi possível registrar sua visita agora. Tente novamente.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
      {/* Editorial Atelier Left Column */}
      <aside className="order-2 lg:order-1 lg:col-span-5 flex flex-col">
        <div className="relative overflow-hidden rounded-2xl border border-[#E6E3DC] bg-[#171614] flex flex-col justify-between min-h-[280px] lg:min-h-[600px] lg:h-full">
          <ResilientImage
            src={ATELIER_HERO_IMAGE}
            alt="Pátio interno do atelier Caçambaria com plantas, livros e mesas de madeira sob luz natural"
            title="Atelier Caçambaria"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#141311]/95 via-[#141311]/55 to-[#141311]/25"
          />

          <div className="relative z-10 p-6 sm:p-8 flex items-center justify-between text-xs text-[#F9F8F5]/85">
            <span className="font-mono tabular-nums tracking-wide">
              {nowClock.dateFormatted} · {nowClock.timeFormatted}
            </span>
          </div>

          <div className="relative z-10 p-6 sm:p-8 mt-auto space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs tracking-[0.14em] uppercase text-[#E6DFD1]/85 font-medium">
                Atelier e Casa Cultural
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#F9F8F5] leading-[1.12]">
                Bem-vindo à Caçambaria
              </h2>
              <p className="text-sm sm:text-[15px] text-[#E6E3DC]/90 leading-relaxed max-w-md">
                Registre sua chegada para acompanhar nossa programação cultural e
                ajudar a mapear os encontros em cada espaço da casa.
              </p>
            </div>

            <div className="pt-4 border-t border-white/15 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-[#E6E3DC]/85">
              <span>Biblioteca Eu Passarinho</span>
              <span>Cinema na Laje</span>
              <span>Estúdio Wilson Moraes</span>
              <span>Passarinhando Café</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Primary Interactive Check-in Column (Appears FIRST on mobile for instant QR scan use) */}
      <section
        aria-label="Check-in de visitantes"
        className="order-1 lg:order-2 lg:col-span-7 flex flex-col"
      >
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 sm:p-8 lg:p-10 flex-1 flex flex-col justify-between">
          {/* STEP 0: Initial Question (Opens immediately, zero login required) */}
          {step === 'question' && (
            <div className="flex-1 flex flex-col justify-between gap-8">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5953]">
                  <span>Recepção Digital</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {nowClock.dateFormatted} às {nowClock.timeFormatted.slice(0, 5)}
                  </span>
                </div>

                <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#171614] leading-[1.15]">
                  Você já fez seu cadastro de frequentador da Caçambaria?
                </h1>

                <p className="text-[15px] text-[#5C5953] leading-relaxed max-w-xl">
                  Leva menos de um minuto. Se já veio antes, basta localizar seu
                  nome, celular ou outro dado e escolher qual espaço vai visitar
                  hoje.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setHasSearched(false);
                    setStep('search');
                  }}
                  className="group min-h-[124px] rounded-xl border border-[#144D3A] bg-[#144D3A] text-white p-6 text-left flex flex-col justify-between gap-4 hover:bg-[#0F3D2E] active:scale-[0.99] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#144D3A] cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="font-serif text-2xl font-medium">Sim</span>
                    <UserCheck
                      className="w-5 h-5 text-white/80 group-hover:translate-x-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-white">
                      Já tenho cadastro
                    </p>
                    <p className="text-xs text-white/75 leading-relaxed">
                      Identifique-se por nome, WhatsApp, CPF, cidade ou e-mail.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setExistingMatch(null);
                    setStep('register');
                  }}
                  className="group min-h-[124px] rounded-xl border border-[#D4CFC4] bg-[#F9F8F5] text-[#171614] p-6 text-left flex flex-col justify-between gap-4 hover:border-[#144D3A] hover:bg-white active:scale-[0.99] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#144D3A] cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="font-serif text-2xl font-medium">Não</span>
                    <UserPlus
                      className="w-5 h-5 text-[#144D3A] group-hover:translate-x-0.5 transition-transform"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#171614]">
                      Fazer meu cadastro agora
                    </p>
                    <p className="text-xs text-[#5C5953] leading-relaxed">
                      Primeira vez? Preencha seus dados e escolha o ambiente.
                    </p>
                  </div>
                </button>
              </div>

              <div className="pt-5 border-t border-[#ECEAE3] text-xs text-[#5C5953]">
                Data e hora registradas automaticamente na sua chegada.
              </div>
            </div>
          )}

          {/* STEP 1A: Scenario 1 — New Visitor Registration */}
          {step === 'register' && (
            <form
              onSubmit={handleRegisterSubmit}
              noValidate
              className="flex-1 flex flex-col justify-between gap-6"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep('question')}
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[#5C5953] hover:text-[#171614] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    Voltar
                  </button>
                  <span className="text-xs text-[#5C5953]">
                    Passo 1 de 2 · Novo cadastro
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#171614]">
                    Cadastro de frequentador
                  </h1>
                  <p className="text-sm text-[#5C5953]">
                    Preencha seus dados uma única vez. Nas próximas visitas, basta
                    buscar seu nome ou telefone.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="cad-nome"
                      className="block text-sm font-medium text-[#171614] mb-1.5"
                    >
                      Nome Completo
                    </label>
                    <input
                      id="cad-nome"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ex.: Maria Clara Oliveira"
                      className="w-full min-h-[48px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-4 py-2.5 text-[15px] text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cad-whatsapp"
                      className="block text-sm font-medium text-[#171614] mb-1.5"
                    >
                      WhatsApp
                    </label>
                    <input
                      id="cad-whatsapp"
                      type="tel"
                      inputMode="numeric"
                      required
                      autoComplete="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(formatWhatsApp(e.target.value))}
                      placeholder="(11) 99999-0000"
                      className="w-full min-h-[48px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-4 py-2.5 text-[15px] font-mono tabular-nums text-[#171614] placeholder:font-sans placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cad-cpf"
                      className="block text-sm font-medium text-[#171614] mb-1.5"
                    >
                      CPF
                    </label>
                    <input
                      id="cad-cpf"
                      type="text"
                      inputMode="numeric"
                      required
                      value={cpf}
                      onChange={(e) => setCpf(formatCPF(e.target.value))}
                      placeholder="000.000.000-00"
                      className="w-full min-h-[48px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-4 py-2.5 text-[15px] font-mono tabular-nums text-[#171614] placeholder:font-sans placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cad-cidade"
                      className="block text-sm font-medium text-[#171614] mb-1.5"
                    >
                      Cidade
                    </label>
                    <input
                      id="cad-cidade"
                      type="text"
                      required
                      autoComplete="address-level2"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Ex.: São Paulo"
                      className="w-full min-h-[48px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-4 py-2.5 text-[15px] text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15 transition-colors"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cad-email"
                      className="block text-sm font-medium text-[#171614] mb-1.5"
                    >
                      E-mail
                    </label>
                    <input
                      id="cad-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nome@email.com"
                      className="w-full min-h-[48px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-4 py-2.5 text-[15px] text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15 transition-colors"
                    />
                  </div>
                </div>

                {/* Consent text without "Aviso LGPD" prefix */}
                <label
                  htmlFor="cad-lgpd"
                  className="flex items-start gap-3.5 rounded-xl border border-[#E6E3DC] bg-[#F9F8F5] p-4 cursor-pointer hover:border-[#144D3A]/50 transition-colors"
                >
                  <span className="mt-0.5 flex items-center justify-center">
                    <input
                      id="cad-lgpd"
                      type="checkbox"
                      checked={lgpdAccepted}
                      onChange={(e) => setLgpdAccepted(e.target.checked)}
                      className="w-5 h-5 rounded border-[#B8B2A6] text-[#144D3A] accent-[#144D3A] focus:ring-[#144D3A]"
                    />
                  </span>
                  <span className="text-xs sm:text-[13px] text-[#3B3935] leading-relaxed">
                    {LGPD_NOTICE_TEXT}
                  </span>
                </label>

                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#9A3412]/25 bg-[#FEF3EE] p-4 text-sm text-[#7C2D12] space-y-3"
                  >
                    <p>{formError}</p>
                    {existingMatch && (
                      <button
                        type="button"
                        onClick={() => handleSelectReturningVisitor(existingMatch)}
                        className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#144D3A] text-white text-sm font-medium hover:bg-[#0F3D2E] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Continuar como {getFirstName(existingMatch.displayName)}
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep('search')}
                  className="text-sm text-[#5C5953] hover:text-[#171614] underline underline-offset-4 text-left cursor-pointer"
                >
                  Já tenho cadastro
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-xl bg-[#144D3A] text-white text-sm font-semibold hover:bg-[#0F3D2E] disabled:opacity-60 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSubmitting ? 'Salvando...' : 'Salvar e escolher ambiente'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 1B: Scenario 2 — Broad Privacy-Safe Returning Visitor Search */}
          {step === 'search' && (
            <div className="flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep('question')}
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[#5C5953] hover:text-[#171614] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    Voltar
                  </button>
                  <span className="text-xs text-[#5C5953]">
                    Passo 1 de 2 · Identificação
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#171614]">
                    Confirme seu cadastro
                  </h1>
                  <p className="text-sm text-[#5C5953]">
                    Digite qualquer informação do seu cadastro: nome, WhatsApp,
                    CPF, e-mail ou cidade.
                  </p>
                </div>

                <div className="relative">
                  {isSearching ? (
                    <Loader2
                      className="w-5 h-5 text-[#144D3A] animate-spin absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  ) : (
                    <Search
                      className="w-5 h-5 text-[#78746C] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ex.: Maria, 98412-3301, 3301, CPF, cidade ou e-mail..."
                    aria-label="Buscar cadastro por nome, WhatsApp, CPF, e-mail ou cidade"
                    className="w-full min-h-[52px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] pl-12 pr-4 py-3 text-base text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15 transition-colors"
                  />
                </div>

                {/* Search Results Area */}
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {searchError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#9A3412]/25 bg-[#FEF3EE] p-4 text-sm text-[#7C2D12]"
                    >
                      {searchError}
                    </div>
                  ) : searchQuery.trim().length < 2 ? (
                    <div className="rounded-xl border border-dashed border-[#D4CFC4] bg-[#FAF9F6] p-5 text-sm text-[#5C5953] space-y-1.5">
                      <p className="font-medium text-[#171614]">
                        Busca ampla ativada
                      </p>
                      <p className="text-xs leading-relaxed">
                        Você pode digitar o primeiro nome, sobrenome, os últimos
                        4 dígitos do WhatsApp, número completo, CPF, cidade ou
                        e-mail.
                      </p>
                    </div>
                  ) : isSearching && !hasSearched ? (
                    <div className="rounded-xl border border-[#E6E3DC] bg-[#FAF9F6] p-6 text-center text-sm text-[#5C5953]">
                      Procurando seu cadastro...
                    </div>
                  ) : hasSearched && searchResults.length === 0 ? (
                    <div className="rounded-xl border border-[#E6E3DC] bg-[#F9F8F5] p-6 space-y-3">
                      <p className="text-sm font-medium text-[#171614]">
                        Nenhum cadastro encontrado para &ldquo;{searchQuery}&rdquo;.
                      </p>
                      <p className="text-xs text-[#5C5953] leading-relaxed">
                        Tente buscar por outro dado (como WhatsApp, CPF ou
                        e-mail) ou faça seu cadastro rapidamente agora.
                      </p>
                      <button
                        type="button"
                        onClick={prefillRegisterFromSearch}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#144D3A] text-white text-sm font-medium hover:bg-[#0F3D2E] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Fazer cadastro agora
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#ECEAE3] rounded-xl border border-[#E6E3DC] bg-white overflow-hidden">
                      {searchResults.map((match) => (
                        <button
                          key={match.id}
                          type="button"
                          onClick={() => handleSelectReturningVisitor(match)}
                          className="w-full p-4 sm:p-5 text-left hover:bg-[#F9F8F5] active:bg-[#F1EFE9] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="font-medium text-[15px] text-[#171614] truncate">
                              {match.displayName}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5C5953]">
                              <span className="font-mono tabular-nums">
                                {match.maskedWhatsapp}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                CPF {match.maskedCpf}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{match.city}</span>
                            </div>
                            <p className="text-xs text-[#78746C]">
                              {match.maskedEmail}
                            </p>
                          </div>

                          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#144D3A] whitespace-nowrap shrink-0">
                            Sou eu
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-[#ECEAE3] flex items-center justify-between gap-4 text-xs text-[#5C5953]">
                <span>Não encontrou seu nome na lista?</span>
                <button
                  type="button"
                  onClick={prefillRegisterFromSearch}
                  className="font-semibold text-[#144D3A] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Criar novo cadastro
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Environment Selection */}
          {step === 'environment' && activeVisitor && (
            <div className="flex-1 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep('question')}
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[#5C5953] hover:text-[#171614] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    Trocar visitante
                  </button>
                  <span className="text-xs text-[#5C5953]">
                    Passo 2 de 2 · Escolha do ambiente
                  </span>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs text-[#144D3A] font-medium">
                    Olá, {getFirstName(activeVisitor.displayName)} ·{' '}
                    <span className="font-mono tabular-nums text-[#5C5953] font-normal">
                      {nowClock.dateFormatted} às {nowClock.timeFormatted.slice(0, 5)}
                    </span>
                  </p>
                  <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#171614]">
                    Qual ambiente da Caçambaria você veio visitar?
                  </h1>
                </div>

                {/* 4 Photographed Environments + Outros */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {ENVIRONMENTS.map((env) => {
                    const isSelected = selectedEnv === env.id;
                    const isOthers = env.id === 'outros';

                    return (
                      <button
                        key={env.id}
                        type="button"
                        onClick={() => {
                          setSelectedEnv(env.id);
                          setEnvError(null);
                        }}
                        aria-pressed={isSelected}
                        className={`group text-left rounded-xl border overflow-hidden transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#144D3A] cursor-pointer ${
                          isOthers ? 'sm:col-span-2' : ''
                        } ${
                          isSelected
                            ? 'border-[#144D3A] ring-2 ring-[#144D3A]/20 bg-[#F4F8F6]'
                            : 'border-[#E6E3DC] bg-white hover:border-[#B8B2A6]'
                        }`}
                      >
                        {!isOthers ? (
                          <div className="flex sm:flex-col h-full">
                            <div className="relative w-24 sm:w-full h-24 sm:h-28 shrink-0 overflow-hidden bg-[#ECEAE3]">
                              <ResilientImage
                                src={env.image}
                                alt={env.name}
                                title={env.shortName}
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                              />
                              {isSelected && (
                                <span
                                  aria-hidden="true"
                                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#144D3A] text-white flex items-center justify-center shadow-sm"
                                >
                                  <Check className="w-4 h-4" />
                                </span>
                              )}
                            </div>
                            <div className="p-3.5 flex-1 flex flex-col justify-center">
                              <span className="font-serif text-[17px] font-medium text-[#171614] leading-snug">
                                {env.name}
                              </span>
                              <span className="text-xs text-[#5C5953] mt-1 leading-relaxed line-clamp-2">
                                {env.description}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 flex items-center justify-between gap-4">
                            <div className="space-y-0.5">
                              <span className="font-serif text-[17px] font-medium text-[#171614] block">
                                {env.name}
                              </span>
                              <span className="text-xs text-[#5C5953] block">
                                {env.description}
                              </span>
                            </div>
                            <span
                              aria-hidden="true"
                              className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'bg-[#144D3A] border-[#144D3A] text-white'
                                  : 'border-[#D4CFC4] text-transparent'
                              }`}
                            >
                              <Check className="w-4 h-4" />
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Expandable text field when "Outros" is selected */}
                {selectedEnv === 'outros' && (
                  <div className="rounded-xl border border-[#D4CFC4] bg-[#F9F8F5] p-4 space-y-3">
                    <label
                      htmlFor="outros-detalhe"
                      className="block text-sm font-medium text-[#171614]"
                    >
                      O que você veio fazer hoje na Caçambaria?
                    </label>
                    <textarea
                      ref={otherInputRef}
                      id="outros-detalhe"
                      rows={2}
                      value={otherDetail}
                      onChange={(e) => {
                        setOtherDetail(e.target.value);
                        setEnvError(null);
                      }}
                      placeholder="Ex.: Oficina de cerâmica, feira de arte, entrega de equipamentos ou conversar com a equipe..."
                      className="w-full rounded-lg border border-[#D4CFC4] bg-white px-3.5 py-2.5 text-sm text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15"
                    />
                    <div className="flex flex-wrap gap-2">
                      {OTHER_ACTIVITY_SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => {
                            setOtherDetail(suggestion);
                            setEnvError(null);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#D4CFC4] bg-white text-xs font-medium text-[#3B3935] hover:border-[#144D3A] hover:text-[#144D3A] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {envError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#9A3412]/25 bg-[#FEF3EE] p-3.5 text-sm text-[#7C2D12]"
                  >
                    {envError}
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#5C5953]">
                  <Clock className="w-4 h-4 text-[#78746C]" aria-hidden="true" />
                  <span>
                    Entrada captada automaticamente em{' '}
                    <span className="font-mono tabular-nums text-[#171614]">
                      {nowClock.dateFormatted} · {nowClock.timeFormatted}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmVisit}
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-xl bg-[#144D3A] text-white text-sm font-semibold hover:bg-[#0F3D2E] disabled:opacity-60 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSubmitting ? 'Registrando...' : 'Confirmar visita'}
                  <Check className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Visit Recorded Confirmation */}
          {step === 'done' && completedVisit && (
            <div className="flex-1 flex flex-col justify-between gap-8 py-2">
              <div className="space-y-5">
                <div className="w-12 h-12 rounded-full bg-[#144D3A]/10 text-[#144D3A] flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#144D3A]">
                    Entrada confirmada
                  </p>
                  <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#171614] leading-tight">
                    Aproveite a Caçambaria,{' '}
                    {getFirstName(completedVisit.visitorName)}!
                  </h1>
                  <p className="text-sm text-[#5C5953] leading-relaxed">
                    Sua presença foi registrada com sucesso. Boa experiência no
                    atelier.
                  </p>
                </div>

                <dl className="divide-y divide-[#ECEAE3] rounded-xl border border-[#E6E3DC] bg-[#F9F8F5] px-5">
                  <div className="py-3.5 flex items-center justify-between gap-4 text-sm">
                    <dt className="text-[#5C5953]">Frequentador</dt>
                    <dd className="font-medium text-[#171614] text-right">
                      {completedVisit.visitorName}
                    </dd>
                  </div>
                  <div className="py-3.5 flex items-center justify-between gap-4 text-sm">
                    <dt className="text-[#5C5953]">Ambiente</dt>
                    <dd className="font-medium text-[#171614] text-right flex items-center gap-1.5">
                      <MapPin
                        className="w-4 h-4 text-[#144D3A] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{completedVisit.environmentName}</span>
                    </dd>
                  </div>
                  {completedVisit.otherDetail && (
                    <div className="py-3.5 flex items-start justify-between gap-4 text-sm">
                      <dt className="text-[#5C5953]">Atividade</dt>
                      <dd className="font-medium text-[#171614] text-right max-w-xs">
                        {completedVisit.otherDetail}
                      </dd>
                    </div>
                  )}
                  <div className="py-3.5 flex items-center justify-between gap-4 text-sm">
                    <dt className="text-[#5C5953]">Data e hora</dt>
                    <dd className="font-mono tabular-nums text-[#171614]">
                      {completedVisit.dateFormatted} ·{' '}
                      {completedVisit.timeFormatted}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <p className="text-xs text-[#5C5953]">
                  Presença registrada automaticamente na Caçambaria.
                </p>
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center justify-center gap-2 min-h-[52px] px-6 py-3 rounded-xl bg-[#171614] text-white text-sm font-semibold hover:bg-[#2E2C28] active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Registrar nova entrada
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
