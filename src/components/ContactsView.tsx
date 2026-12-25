import {FormEvent, useMemo, useState} from 'react';
import {Download, MessageCircle, Search, ShieldCheck, Trash2, UserPlus} from 'lucide-react';
import {ENVIRONMENTS} from '../data/environments';
import {BOOTSTRAPPED_ADMIN_EMAIL} from '../firebase';
import {AdminEmailEntry, EnvironmentId, VisitRecord, Visitor} from '../types';
import {
  formatIsoDateShort,
  isValidEmail,
  normalizeText,
  onlyDigits,
  searchVisitors,
} from '../utils/formatters';

interface ContactsViewProps {
  visitors: Visitor[];
  visits: VisitRecord[];
  adminEmails: AdminEmailEntry[];
  onDeleteVisitor: (visitorId: string) => void;
  onDeleteVisit: (visitId: string) => void;
  onAddAdminEmail: (email: string, label: string) => Promise<void>;
  onRemoveAdminEmail: (email: string) => Promise<void>;
  onOpenExport: () => void;
  onLoadDemoData: () => void;
}

type ContactsTab = 'cadastros' | 'visitas' | 'equipe';

export function ContactsView({
  visitors,
  visits,
  adminEmails,
  onDeleteVisitor,
  onDeleteVisit,
  onAddAdminEmail,
  onRemoveAdminEmail,
  onOpenExport,
  onLoadDemoData,
}: ContactsViewProps) {
  const [activeTab, setActiveTab] = useState<ContactsTab>('cadastros');
  const [query, setQuery] = useState('');
  const [envFilter, setEnvFilter] = useState<EnvironmentId | 'todos'>('todos');
  const [pendingDelete, setPendingDelete] = useState<{
    type: 'visitor' | 'visit' | 'admin';
    id: string;
    label: string;
  } | null>(null);

  // Team access form (Carol / staff)
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);

  const visitCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of visits) {
      map.set(v.visitorId, (map.get(v.visitorId) ?? 0) + 1);
    }
    return map;
  }, [visits]);

  const filteredVisitors = useMemo(() => {
    if (!query.trim()) {
      return [...visitors].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return searchVisitors(query, visitors, visits).map((m) => m.visitor);
  }, [query, visitors, visits]);

  const filteredVisits = useMemo(() => {
    const normQ = normalizeText(query);
    const digitsQ = onlyDigits(query);

    return visits.filter((visit) => {
      if (envFilter !== 'todos' && visit.environmentId !== envFilter) {
        return false;
      }
      if (!normQ) return true;

      const haystack = normalizeText(
        `${visit.visitorName} ${visit.visitorCity} ${visit.visitorEmail} ${visit.environmentName} ${visit.otherDetail ?? ''} ${visit.dateFormatted}`
      );
      if (haystack.includes(normQ)) return true;
      if (
        digitsQ.length >= 2 &&
        (onlyDigits(visit.visitorWhatsapp).includes(digitsQ) ||
          onlyDigits(visit.visitorCpf).includes(digitsQ))
      ) {
        return true;
      }
      return false;
    });
  }, [visits, query, envFilter]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'visitor') {
      onDeleteVisitor(pendingDelete.id);
    } else if (pendingDelete.type === 'visit') {
      onDeleteVisit(pendingDelete.id);
    } else {
      await onRemoveAdminEmail(pendingDelete.id);
    }
    setPendingDelete(null);
  };

  const handleAddAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const cleanName = newAdminName.trim();
    const cleanEmail = newAdminEmail.trim().toLowerCase();

    if (cleanName.length < 2) {
      setAdminError('Informe o nome da pessoa (ex.: Carol).');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setAdminError('Informe um e-mail Google válido.');
      return;
    }
    if (cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      setAdminError('Este e-mail já é administrador principal.');
      return;
    }

    setIsAddingAdmin(true);
    try {
      await onAddAdminEmail(cleanEmail, cleanName);
      setNewAdminName('');
      setNewAdminEmail('');
    } catch {
      setAdminError('Não foi possível autorizar este e-mail. Tente novamente.');
    } finally {
      setIsAddingAdmin(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
        <div className="space-y-1.5">
          <p className="text-xs text-[#5C5953]">
            Base da Caçambaria · {visitors.length} cadastros · {visits.length}{' '}
            visitas
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#171614]">
            Cadastros, histórico e equipe
          </h1>
          <p className="text-sm text-[#5C5953]">
            Consulte contatos, confira data e hora de cada entrada ou autorize o
            e-mail Google da Carol para acessar a gestão.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {visitors.length === 0 && (
            <button
              type="button"
              onClick={onLoadDemoData}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4CFC4] bg-white text-xs font-medium text-[#171614] hover:border-[#144D3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Carregar dados de teste
            </button>
          )}
          <button
            type="button"
            onClick={onOpenExport}
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#144D3A] text-white text-xs font-semibold hover:bg-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Exportar para planilha
          </button>
        </div>
      </div>

      {/* Toolbar: Segmented tabs + search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Alternar entre cadastros, visitas e equipe"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border border-[#E6E3DC] bg-white self-start"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'cadastros'}
            onClick={() => setActiveTab('cadastros')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'cadastros'
                ? 'bg-[#171614] text-white'
                : 'text-[#5C5953] hover:text-[#171614]'
            }`}
          >
            Frequentadores ({visitors.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'visitas'}
            onClick={() => setActiveTab('visitas')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'visitas'
                ? 'bg-[#171614] text-white'
                : 'text-[#5C5953] hover:text-[#171614]'
            }`}
          >
            Registro de visitas ({visits.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'equipe'}
            onClick={() => setActiveTab('equipe')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'equipe'
                ? 'bg-[#171614] text-white'
                : 'text-[#5C5953] hover:text-[#171614]'
            }`}
          >
            Equipe da gestão ({adminEmails.length + 1})
          </button>
        </div>

        {activeTab !== 'equipe' && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1 lg:max-w-2xl lg:justify-end">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#78746C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nome, WhatsApp, CPF, cidade ou e-mail..."
                aria-label="Filtrar registros"
                className="w-full min-h-[44px] rounded-xl border border-[#D4CFC4] bg-white pl-10 pr-4 py-2 text-sm text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15"
              />
            </div>

            {activeTab === 'visitas' && (
              <select
                value={envFilter}
                onChange={(e) =>
                  setEnvFilter(e.target.value as EnvironmentId | 'todos')
                }
                aria-label="Filtrar por ambiente"
                className="min-h-[44px] rounded-xl border border-[#D4CFC4] bg-white px-3.5 py-2 text-sm text-[#171614] focus:border-[#144D3A] focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15"
              >
                <option value="todos">Todos os ambientes</option>
                {ENVIRONMENTS.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'equipe' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddAdminSubmit}
            className="lg:col-span-5 rounded-2xl border border-[#E6E3DC] bg-white p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-serif text-xl font-medium text-[#171614]">
                Autorizar acesso à gestão
              </h2>
              <p className="text-xs text-[#5C5953] leading-relaxed">
                Adicione o e-mail Google da Carol ou de outros responsáveis pela
                Caçambaria. Assim que entrarem no aplicativo de gestão com essa
                conta, terão acesso completo.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="admin-label"
                  className="block text-xs font-medium text-[#171614] mb-1"
                >
                  Nome
                </label>
                <input
                  id="admin-label"
                  type="text"
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="Ex.: Carol — Caçambaria"
                  className="w-full min-h-[44px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-3.5 py-2 text-sm text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-[#171614] mb-1"
                >
                  E-mail da conta Google
                </label>
                <input
                  id="admin-email"
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="carol@gmail.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-3.5 py-2 text-sm text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {adminError && (
              <p
                role="alert"
                className="rounded-xl border border-[#9A3412]/25 bg-[#FEF3EE] p-3 text-xs text-[#7C2D12]"
              >
                {adminError}
              </p>
            )}

            <button
              type="submit"
              disabled={isAddingAdmin}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#144D3A] text-white text-sm font-semibold hover:bg-[#0F3D2E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {isAddingAdmin ? 'Salvando...' : 'Autorizar e-mail'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-[#E6E3DC] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#ECEAE3] bg-[#FAF9F6] flex items-center justify-between">
              <span className="text-xs font-medium text-[#5C5953]">
                Contas autorizadas no aplicativo Caçambaria Gestão
              </span>
              <ShieldCheck
                className="w-4 h-4 text-[#144D3A]"
                aria-hidden="true"
              />
            </div>

            <div className="divide-y divide-[#ECEAE3]">
              <div className="px-6 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#171614]">
                    Administrador principal
                  </p>
                  <p className="text-xs font-mono text-[#5C5953] truncate">
                    {BOOTSTRAPPED_ADMIN_EMAIL}
                  </p>
                </div>
                <span className="text-xs text-[#78746C] whitespace-nowrap">
                  Permanente
                </span>
              </div>

              {adminEmails.map((entry) => (
                <div
                  key={entry.email}
                  className="px-6 py-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#171614] truncate">
                      {entry.label}
                    </p>
                    <p className="text-xs font-mono text-[#5C5953] truncate">
                      {entry.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({
                        type: 'admin',
                        id: entry.email,
                        label: `${entry.label} (${entry.email})`,
                      })
                    }
                    aria-label={`Revogar acesso de ${entry.email}`}
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#78746C] hover:text-[#9A3412] hover:bg-[#FEF3EE] transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white overflow-hidden">
          {activeTab === 'cadastros' ? (
            filteredVisitors.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-serif text-lg text-[#171614]">
                  {visitors.length === 0
                    ? 'Nenhum frequentador cadastrado ainda'
                    : 'Nenhum cadastro encontrado para essa busca'}
                </p>
                <p className="text-xs text-[#5C5953]">
                  Os contatos preenchidos no aplicativo de check-in aparecem
                  automaticamente aqui.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#ECEAE3] bg-[#FAF9F6] text-xs font-medium text-[#5C5953]">
                      <th className="py-3.5 px-5">Nome Completo</th>
                      <th className="py-3.5 px-4">WhatsApp</th>
                      <th className="py-3.5 px-4">CPF</th>
                      <th className="py-3.5 px-4">Cidade</th>
                      <th className="py-3.5 px-4">E-mail</th>
                      <th className="py-3.5 px-4 text-right">Visitas</th>
                      <th className="py-3.5 px-4">Cadastro</th>
                      <th className="py-3.5 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE3] text-sm">
                    {filteredVisitors.map((visitor) => {
                      const waDigits = onlyDigits(visitor.whatsapp);
                      const totalVisits = visitCountMap.get(visitor.id) ?? 0;
                      return (
                        <tr
                          key={visitor.id}
                          className="hover:bg-[#FAF9F6] transition-colors"
                        >
                          <td className="py-3.5 px-5 font-medium text-[#171614] whitespace-nowrap">
                            {visitor.fullName}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#3B3935] whitespace-nowrap">
                            {visitor.whatsapp}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#5C5953] whitespace-nowrap">
                            {visitor.cpf}
                          </td>
                          <td className="py-3.5 px-4 text-[#3B3935] whitespace-nowrap">
                            {visitor.city}
                          </td>
                          <td className="py-3.5 px-4 text-[#5C5953] max-w-[200px] truncate">
                            {visitor.email}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#171614]">
                            {totalVisits}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#5C5953] whitespace-nowrap">
                            {formatIsoDateShort(visitor.createdAt)}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <a
                                href={`https://wa.me/55${waDigits}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Abrir WhatsApp de ${visitor.fullName}`}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#144D3A] hover:bg-[#144D3A]/10 transition-colors"
                              >
                                <MessageCircle
                                  className="w-4 h-4"
                                  aria-hidden="true"
                                />
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    type: 'visitor',
                                    id: visitor.id,
                                    label: visitor.fullName,
                                  })
                                }
                                aria-label={`Remover cadastro de ${visitor.fullName}`}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#78746C] hover:text-[#9A3412] hover:bg-[#FEF3EE] transition-colors cursor-pointer"
                              >
                                <Trash2
                                  className="w-4 h-4"
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredVisits.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="font-serif text-lg text-[#171614]">
                {visits.length === 0
                  ? 'Nenhuma visita registrada ainda'
                  : 'Nenhuma visita corresponde aos filtros atuais'}
              </p>
              <p className="text-xs text-[#5C5953]">
                Cada entrada registra automaticamente data, hora, frequentador e
                ambiente escolhido.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#ECEAE3] bg-[#FAF9F6] text-xs font-medium text-[#5C5953]">
                    <th className="py-3.5 px-5">Data</th>
                    <th className="py-3.5 px-4">Hora</th>
                    <th className="py-3.5 px-4">Frequentador</th>
                    <th className="py-3.5 px-4">WhatsApp</th>
                    <th className="py-3.5 px-4">Ambiente</th>
                    <th className="py-3.5 px-4">Detalhe (Outros)</th>
                    <th className="py-3.5 px-4 text-right">Remover</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE3] text-sm">
                  {filteredVisits.map((visit) => (
                    <tr
                      key={visit.id}
                      className="hover:bg-[#FAF9F6] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-[#171614] whitespace-nowrap">
                        {visit.dateFormatted}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#5C5953] whitespace-nowrap">
                        {visit.timeFormatted}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#171614] whitespace-nowrap">
                        {visit.visitorName}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[#5C5953] whitespace-nowrap">
                        {visit.visitorWhatsapp}
                      </td>
                      <td className="py-3.5 px-4 text-[#144D3A] font-medium whitespace-nowrap">
                        {visit.environmentName}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#5C5953] max-w-[260px]">
                        {visit.otherDetail || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              type: 'visit',
                              id: visit.id,
                              label: `${visit.visitorName} (${visit.environmentName} em ${visit.dateFormatted})`,
                            })
                          }
                          aria-label={`Remover visita de ${visit.visitorName}`}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#78746C] hover:text-[#9A3412] hover:bg-[#FEF3EE] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Custom Confirmation Modal */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-6 space-y-5 shadow-xl">
            <div className="space-y-2">
              <h2
                id="delete-modal-title"
                className="font-serif text-xl font-medium text-[#171614]"
              >
                Confirmar exclusão
              </h2>
              <p className="text-sm text-[#5C5953] leading-relaxed">
                Deseja remover{' '}
                <span className="font-medium text-[#171614]">
                  {pendingDelete.label}
                </span>
                ? Esta ação não pode ser desfeita.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4CFC4] text-sm font-medium text-[#171614] hover:bg-[#F9F8F5] transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#9A3412] text-white text-sm font-medium hover:bg-[#7C2D12] transition-colors whitespace-nowrap cursor-pointer"
              >
                Remover
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
