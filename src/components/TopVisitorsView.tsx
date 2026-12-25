import {useMemo, useState} from 'react';
import {Calendar, Download, MessageCircle, Search, Trophy} from 'lucide-react';
import {ENVIRONMENTS} from '../data/environments';
import {EnvironmentId, PeriodFilter, VisitRecord, Visitor} from '../types';
import {normalizeText, onlyDigits} from '../utils/formatters';

interface TopVisitorsViewProps {
  visitors: Visitor[];
  visits: VisitRecord[];
  onOpenExport: () => void;
  onLoadDemoData: () => void;
}

const PERIOD_OPTIONS: {id: PeriodFilter; label: string}[] = [
  {id: 'hoje', label: 'Hoje'},
  {id: '7dias', label: '7 dias'},
  {id: '30dias', label: '30 dias'},
  {id: '90dias', label: '90 dias'},
  {id: 'ano', label: 'Este ano'},
  {id: 'tudo', label: 'Todo período'},
  {id: 'personalizado', label: 'Personalizado'},
];

interface RankedVisitor {
  visitorId: string;
  fullName: string;
  whatsapp: string;
  city: string;
  email: string;
  visitCount: number;
  sharePercent: number;
  favoriteEnvironment: string;
  lastVisitDate: string;
  lastVisitTime: string;
  environmentSummary: {name: string; count: number}[];
}

function getTodayInputDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysAgoInputDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TopVisitorsView({
  visitors,
  visits,
  onOpenExport,
  onLoadDemoData,
}: TopVisitorsViewProps) {
  const [period, setPeriod] = useState<PeriodFilter>('30dias');
  const [customStart, setCustomStart] = useState<string>(() =>
    getDaysAgoInputDate(30)
  );
  const [customEnd, setCustomEnd] = useState<string>(() => getTodayInputDate());
  const [envFilter, setEnvFilter] = useState<EnvironmentId | 'todos'>('todos');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredVisits = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    return visits.filter((visit) => {
      if (envFilter !== 'todos' && visit.environmentId !== envFilter) {
        return false;
      }

      const ts = new Date(visit.timestamp).getTime();
      if (Number.isNaN(ts)) return false;

      if (period === 'tudo') return true;
      if (period === 'hoje') return ts >= startOfToday;
      if (period === '7dias') {
        return ts >= startOfToday - 6 * 24 * 60 * 60 * 1000;
      }
      if (period === '30dias') {
        return ts >= startOfToday - 29 * 24 * 60 * 60 * 1000;
      }
      if (period === '90dias') {
        return ts >= startOfToday - 89 * 24 * 60 * 60 * 1000;
      }
      if (period === 'ano') {
        const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
        return ts >= startOfYear;
      }
      if (period === 'personalizado') {
        const startMs = customStart
          ? new Date(`${customStart}T00:00:00`).getTime()
          : 0;
        const endMs = customEnd
          ? new Date(`${customEnd}T23:59:59.999`).getTime()
          : Number.MAX_SAFE_INTEGER;
        return ts >= startMs && ts <= endMs;
      }
      return true;
    });
  }, [visits, period, customStart, customEnd, envFilter]);

  const visitorDirectory = useMemo(() => {
    const map = new Map<string, Visitor>();
    for (const v of visitors) {
      map.set(v.id, v);
    }
    return map;
  }, [visitors]);

  const rankedVisitors = useMemo<RankedVisitor[]>(() => {
    const grouped = new Map<
      string,
      {
        visitorId: string;
        fullName: string;
        whatsapp: string;
        city: string;
        email: string;
        count: number;
        lastTimestamp: number;
        lastVisitDate: string;
        lastVisitTime: string;
        envCounts: Map<string, number>;
      }
    >();

    for (const visit of filteredVisits) {
      const key =
        visit.visitorId ||
        onlyDigits(visit.visitorCpf) ||
        onlyDigits(visit.visitorWhatsapp) ||
        normalizeText(visit.visitorName);

      const dir = visitorDirectory.get(visit.visitorId);
      const ts = new Date(visit.timestamp).getTime();

      const existing = grouped.get(key);
      if (!existing) {
        const envCounts = new Map<string, number>();
        envCounts.set(visit.environmentName, 1);
        grouped.set(key, {
          visitorId: visit.visitorId,
          fullName: dir?.fullName || visit.visitorName,
          whatsapp: dir?.whatsapp || visit.visitorWhatsapp,
          city: dir?.city || visit.visitorCity,
          email: dir?.email || visit.visitorEmail,
          count: 1,
          lastTimestamp: ts,
          lastVisitDate: visit.dateFormatted,
          lastVisitTime: visit.timeFormatted,
          envCounts,
        });
      } else {
        existing.count += 1;
        existing.envCounts.set(
          visit.environmentName,
          (existing.envCounts.get(visit.environmentName) ?? 0) + 1
        );
        if (ts > existing.lastTimestamp) {
          existing.lastTimestamp = ts;
          existing.lastVisitDate = visit.dateFormatted;
          existing.lastVisitTime = visit.timeFormatted;
        }
      }
    }

    const total = filteredVisits.length || 1;
    const normQ = normalizeText(searchQuery);
    const digitsQ = onlyDigits(searchQuery);

    return Array.from(grouped.values())
      .map((entry) => {
        const sortedEnvs = Array.from(entry.envCounts.entries())
          .map(([name, count]) => ({name, count}))
          .sort((a, b) => b.count - a.count);

        return {
          visitorId: entry.visitorId,
          fullName: entry.fullName,
          whatsapp: entry.whatsapp,
          city: entry.city,
          email: entry.email,
          visitCount: entry.count,
          sharePercent: Math.round((entry.count / total) * 100),
          favoriteEnvironment: sortedEnvs[0]?.name ?? '—',
          lastVisitDate: entry.lastVisitDate,
          lastVisitTime: entry.lastVisitTime,
          environmentSummary: sortedEnvs,
        };
      })
      .filter((item) => {
        if (!normQ) return true;
        const text = normalizeText(
          `${item.fullName} ${item.city} ${item.email} ${item.favoriteEnvironment}`
        );
        if (text.includes(normQ)) return true;
        if (digitsQ.length >= 2 && onlyDigits(item.whatsapp).includes(digitsQ)) {
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
        return a.fullName.localeCompare(b.fullName, 'pt-BR');
      });
  }, [filteredVisits, visitorDirectory, searchQuery]);

  const topVisitor = rankedVisitors[0];
  const maxVisits = Math.max(topVisitor?.visitCount ?? 1, 1);
  const recurringCount = rankedVisitors.filter((v) => v.visitCount >= 2).length;
  const averageVisits =
    rankedVisitors.length > 0
      ? (filteredVisits.length / rankedVisitors.length).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
        <div className="space-y-1.5">
          <p className="text-xs text-[#5C5953]">
            Fidelidade e recorrência · Caçambaria
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#171614]">
            Maiores frequentadores por período
          </h1>
          <p className="text-sm text-[#5C5953] max-w-2xl">
            Descubra quem mais visita a Caçambaria em cada janela de tempo e
            quais espaços cada frequentador prefere.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#D4CFC4] bg-white text-xs font-medium text-[#171614] hover:border-[#144D3A] hover:text-[#144D3A] transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Exportar dados
        </button>
      </div>

      {/* Period Filter Bar + Optional Custom Date Range */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl border border-[#E6E3DC] bg-white w-fit max-w-full">
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#144D3A] text-white'
                    : 'text-[#5C5953] hover:text-[#171614]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {period === 'personalizado' && (
          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-[#E6E3DC] bg-white p-4">
            <div>
              <label
                htmlFor="ranking-start-date"
                className="block text-xs font-medium text-[#5C5953] mb-1"
              >
                Data inicial
              </label>
              <input
                id="ranking-start-date"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="min-h-[42px] rounded-lg border border-[#D4CFC4] bg-[#FDFCFA] px-3 py-1.5 text-sm font-mono text-[#171614] focus:border-[#144D3A] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="ranking-end-date"
                className="block text-xs font-medium text-[#5C5953] mb-1"
              >
                Data final
              </label>
              <input
                id="ranking-end-date"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="min-h-[42px] rounded-lg border border-[#D4CFC4] bg-[#FDFCFA] px-3 py-1.5 text-sm font-mono text-[#171614] focus:border-[#144D3A] focus:outline-none"
              />
            </div>
            <p className="text-xs text-[#78746C] pb-2 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              Exibindo visitas dentro do intervalo selecionado
            </p>
          </div>
        )}
      </div>

      {/* Empty State when no visits exist at all */}
      {visits.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 sm:p-12 text-center space-y-4 max-w-2xl mx-auto">
          <h2 className="font-serif text-2xl font-medium text-[#171614]">
            Ainda não há visitas registradas
          </h2>
          <p className="text-sm text-[#5C5953] leading-relaxed">
            Conforme os frequentadores fizerem check-in pelo QR Code da
            Caçambaria, o ranking de assiduidade por período aparecerá
            automaticamente aqui.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onLoadDemoData}
              className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl border border-[#D4CFC4] bg-[#F9F8F5] text-sm font-medium text-[#171614] hover:border-[#144D3A] transition-colors cursor-pointer"
            >
              Carregar visitas de teste
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 space-y-2">
              <span className="text-xs text-[#5C5953] block">
                Maior frequentador
              </span>
              <p className="font-serif text-xl sm:text-2xl font-medium text-[#144D3A] leading-tight truncate">
                {topVisitor ? topVisitor.fullName : '—'}
              </p>
              <span className="text-xs text-[#78746C] font-mono tabular-nums block">
                {topVisitor
                  ? `${topVisitor.visitCount} ${
                      topVisitor.visitCount === 1 ? 'visita' : 'visitas'
                    } no período`
                  : 'Sem visitas no período'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 space-y-2">
              <span className="text-xs text-[#5C5953] block">
                Frequentadores recorrentes
              </span>
              <p className="font-mono tabular-nums text-3xl font-medium text-[#171614]">
                {recurringCount}
              </p>
              <span className="text-xs text-[#78746C] block">
                2 ou mais visitas no período
              </span>
            </div>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 space-y-2">
              <span className="text-xs text-[#5C5953] block">
                Média por visitante
              </span>
              <p className="font-mono tabular-nums text-3xl font-medium text-[#171614]">
                {averageVisits}
              </p>
              <span className="text-xs text-[#78746C] block">
                Visitas por pessoa ativa
              </span>
            </div>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 space-y-2">
              <span className="text-xs text-[#5C5953] block">
                Total no período
              </span>
              <p className="font-mono tabular-nums text-3xl font-medium text-[#171614]">
                {filteredVisits.length}
              </p>
              <span className="text-xs text-[#78746C] block">
                {rankedVisitors.length}{' '}
                {rankedVisitors.length === 1
                  ? 'pessoa diferente'
                  : 'pessoas diferentes'}
              </span>
            </div>
          </div>

          {/* Search + Environment Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-[#78746C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar frequentador por nome, WhatsApp ou cidade..."
                aria-label="Filtrar ranking de frequentadores"
                className="w-full min-h-[44px] rounded-xl border border-[#D4CFC4] bg-white pl-10 pr-4 py-2 text-sm text-[#171614] placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15"
              />
            </div>

            <select
              value={envFilter}
              onChange={(e) =>
                setEnvFilter(e.target.value as EnvironmentId | 'todos')
              }
              aria-label="Filtrar ranking por ambiente"
              className="min-h-[44px] rounded-xl border border-[#D4CFC4] bg-white px-3.5 py-2 text-sm text-[#171614] focus:border-[#144D3A] focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15"
            >
              <option value="todos">Todos os ambientes</option>
              {ENVIRONMENTS.map((env) => (
                <option key={env.id} value={env.id}>
                  {env.name}
                </option>
              ))}
            </select>
          </div>

          {/* Ranked Leaderboard */}
          <div className="rounded-2xl border border-[#E6E3DC] bg-white overflow-hidden">
            {rankedVisitors.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="font-serif text-lg text-[#171614]">
                  Nenhum frequentador encontrado neste recorte
                </p>
                <p className="text-xs text-[#5C5953]">
                  Amplie o período selecionado ou remova o filtro de ambiente
                  para ver o ranking completo.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#ECEAE3]">
                {rankedVisitors.map((person, index) => {
                  const barWidth = Math.max(
                    Math.round((person.visitCount / maxVisits) * 100),
                    6
                  );
                  const waDigits = onlyDigits(person.whatsapp);
                  const rankStr = String(index + 1).padStart(2, '0');

                  return (
                    <div
                      key={`${person.visitorId}-${index}`}
                      className="p-5 sm:p-6 hover:bg-[#FAF9F6] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-4 min-w-0 lg:w-[44%]">
                        <div className="flex items-center gap-1.5 pt-0.5 shrink-0">
                          <span
                            className={`font-mono tabular-nums text-sm font-medium w-6 ${
                              index === 0
                                ? 'text-[#144D3A]'
                                : 'text-[#78746C]'
                            }`}
                          >
                            {rankStr}
                          </span>
                          {index === 0 && (
                            <Trophy
                              className="w-4 h-4 text-[#925E18]"
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <p className="font-medium text-[15px] text-[#171614] truncate">
                            {person.fullName}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5C5953]">
                            <span>{person.city || 'Cidade não informada'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {person.whatsapp}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#78746C]">
                            <span>
                              Espaço favorito:{' '}
                              <span className="text-[#144D3A] font-medium">
                                {person.favoriteEnvironment}
                              </span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Última visita:{' '}
                              <span className="font-mono tabular-nums">
                                {person.lastVisitDate}{' '}
                                {person.lastVisitTime.slice(0, 5)}
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-4">
                        <div className="flex-1 space-y-1.5">
                          <div className="h-2.5 rounded-full bg-[#F1EFE9] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${barWidth}%`,
                                backgroundColor:
                                  index === 0 ? '#144D3A' : '#925E18',
                              }}
                            />
                          </div>
                          <p className="text-[11px] text-[#78746C] truncate">
                            {person.environmentSummary
                              .map((e) => `${e.name} (${e.count})`)
                              .join(' · ')}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div className="text-right font-mono tabular-nums">
                            <span className="text-base font-semibold text-[#171614]">
                              {person.visitCount}
                            </span>
                            <span className="text-xs text-[#5C5953] ml-1">
                              {person.visitCount === 1 ? 'visita' : 'visitas'}
                            </span>
                            <span className="block text-[11px] text-[#78746C]">
                              {person.sharePercent}% do período
                            </span>
                          </div>

                          {waDigits.length >= 10 && (
                            <a
                              href={`https://wa.me/55${waDigits}`}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Conversar no WhatsApp com ${person.fullName}`}
                              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#E6E3DC] text-[#144D3A] hover:border-[#144D3A] hover:bg-[#144D3A]/5 transition-colors shrink-0"
                            >
                              <MessageCircle
                                className="w-4 h-4"
                                aria-hidden="true"
                              />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
