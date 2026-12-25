import {useMemo, useState} from 'react';
import {ArrowUpRight, Calendar, Download, Users} from 'lucide-react';
import {ENVIRONMENTS} from '../data/environments';
import {PeriodFilter, VisitRecord, Visitor} from '../types';
import {ResilientImage} from './ResilientImage';

interface AnalyticsViewProps {
  visitors: Visitor[];
  visits: VisitRecord[];
  onGoToTopVisitors: () => void;
  onGoToQrCode: () => void;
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
];

export function AnalyticsView({
  visitors,
  visits,
  onGoToTopVisitors,
  onGoToQrCode,
  onOpenExport,
  onLoadDemoData,
}: AnalyticsViewProps) {
  const [period, setPeriod] = useState<PeriodFilter>('tudo');

  const filteredVisits = useMemo(() => {
    if (period === 'tudo') return visits;
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    if (period === 'hoje') {
      return visits.filter((v) => new Date(v.timestamp).getTime() >= startOfToday);
    }

    if (period === 'ano') {
      const startOfYear = new Date(now.getFullYear(), 0, 1).getTime();
      return visits.filter((v) => new Date(v.timestamp).getTime() >= startOfYear);
    }

    const days = period === '7dias' ? 7 : period === '30dias' ? 30 : 90;
    const cutoff = startOfToday - (days - 1) * 24 * 60 * 60 * 1000;
    return visits.filter((v) => new Date(v.timestamp).getTime() >= cutoff);
  }, [visits, period]);

  const environmentRanking = useMemo(() => {
    const counts = new Map<string, number>();
    for (const visit of filteredVisits) {
      counts.set(visit.environmentId, (counts.get(visit.environmentId) ?? 0) + 1);
    }
    const total = filteredVisits.length;

    return ENVIRONMENTS.map((env) => {
      const count = counts.get(env.id) ?? 0;
      const percent = total > 0 ? Math.round((count / total) * 100) : 0;
      return {
        ...env,
        count,
        percent,
      };
    }).sort((a, b) => b.count - a.count);
  }, [filteredVisits]);

  const topEnvironment = environmentRanking[0];
  const maxEnvCount = Math.max(...environmentRanking.map((e) => e.count), 1);

  const uniqueVisitorsInPeriod = useMemo(() => {
    return new Set(filteredVisits.map((v) => v.visitorId)).size;
  }, [filteredVisits]);

  const visitsTodayCount = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    return visits.filter((v) => v.dateFormatted === todayStr).length;
  }, [visits]);

  const otherActivities = useMemo(() => {
    return filteredVisits
      .filter((v) => v.environmentId === 'outros' && v.otherDetail)
      .slice(0, 10);
  }, [filteredVisits]);

  const timeOfDayBreakdown = useMemo(() => {
    let manha = 0;
    let tarde = 0;
    let noite = 0;
    for (const v of filteredVisits) {
      const hour = new Date(v.timestamp).getHours();
      if (hour < 12) manha++;
      else if (hour < 18) tarde++;
      else noite++;
    }
    const total = filteredVisits.length || 1;
    return [
      {label: 'Manhã (até 12h)', count: manha, pct: Math.round((manha / total) * 100)},
      {label: 'Tarde (12h às 18h)', count: tarde, pct: Math.round((tarde / total) * 100)},
      {label: 'Noite (após 18h)', count: noite, pct: Math.round((noite / total) * 100)},
    ];
  }, [filteredVisits]);

  const topCities = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of visitors) {
      const city = v.city.trim();
      if (!city) continue;
      map.set(city, (map.get(city) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([city, count]) => ({city, count}))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [visitors]);

  return (
    <div className="space-y-8">
      {/* Header Row with Period Filter */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
        <div className="space-y-1.5">
          <p className="text-xs text-[#5C5953]">
            Acompanhamento de público · Caçambaria
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#171614]">
            Ambientes mais visitados
          </h1>
          <p className="text-sm text-[#5C5953] max-w-2xl">
            Veja em tempo real quais espaços atraem mais frequentadores, os
            horários de maior movimento e as atividades registradas em Outros.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filtrar período"
          className="inline-flex items-center gap-1 p-1 rounded-xl border border-[#E6E3DC] bg-white self-start md:self-auto"
        >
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
      </div>

      {/* Empty State if no visits yet */}
      {visits.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 sm:p-12 text-center space-y-5 max-w-2xl mx-auto">
          <div className="space-y-2">
            <h2 className="font-serif text-2xl font-medium text-[#171614]">
              Nenhuma visita registrada ainda
            </h2>
            <p className="text-sm text-[#5C5953] leading-relaxed">
              Assim que os visitantes escanearem o QR Code ou fizerem o primeiro
              check-in, o ranking dos ambientes e o histórico de contatos
              aparecerão automaticamente aqui.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToQrCode}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#144D3A] text-white text-sm font-medium hover:bg-[#0F3D2E] transition-colors whitespace-nowrap cursor-pointer"
            >
              Ver cartaz do QR Code
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onLoadDemoData}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border border-[#D4CFC4] bg-[#F9F8F5] text-[#171614] text-sm font-medium hover:border-[#144D3A] transition-colors whitespace-nowrap cursor-pointer"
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
                Visitas no período
              </span>
              <p className="font-mono tabular-nums text-3xl font-medium text-[#171614]">
                {filteredVisits.length}
              </p>
              <span className="text-xs text-[#78746C] block">
                {uniqueVisitorsInPeriod}{' '}
                {uniqueVisitorsInPeriod === 1
                  ? 'visitante único'
                  : 'visitantes únicos'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 space-y-2">
              <span className="text-xs text-[#5C5953] block">
                Base de contatos
              </span>
              <p className="font-mono tabular-nums text-3xl font-medium text-[#171614]">
                {visitors.length}
              </p>
              <span className="text-xs text-[#78746C] block">
                Frequentadores cadastrados
              </span>
              <button
                type="button"
                onClick={onGoToTopVisitors}
                className="text-xs font-medium text-[#144D3A] hover:underline underline-offset-4 cursor-pointer"
              >
                Ver maiores frequentadores →
              </button>
            </div>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 space-y-2">
              <span className="text-xs text-[#5C5953] block">
                Ambiente em destaque
              </span>
              <p className="font-serif text-xl sm:text-2xl font-medium text-[#144D3A] leading-tight truncate">
                {topEnvironment && topEnvironment.count > 0
                  ? topEnvironment.shortName
                  : '—'}
              </p>
              <span className="text-xs text-[#78746C] font-mono tabular-nums block">
                {topEnvironment && topEnvironment.count > 0
                  ? `${topEnvironment.count} ${
                      topEnvironment.count === 1 ? 'visita' : 'visitas'
                    } (${topEnvironment.percent}%)`
                  : 'Sem registros'}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 space-y-2">
              <span className="text-xs text-[#5C5953] block">
                Entradas hoje
              </span>
              <p className="font-mono tabular-nums text-3xl font-medium text-[#171614]">
                {visitsTodayCount}
              </p>
              <span className="text-xs text-[#78746C] block">
                Atualizado automaticamente
              </span>
            </div>
          </div>

          {/* Main Ranking + Side Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Environment Ranking Card */}
            <div className="lg:col-span-8 rounded-2xl border border-[#E6E3DC] bg-white p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl font-medium text-[#171614]">
                    Ranking de atração por ambiente
                  </h2>
                  <p className="text-xs text-[#5C5953] mt-1">
                    Comparativo direto do volume de visitas em cada espaço da
                    Caçambaria.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenExport}
                  className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg border border-[#D4CFC4] text-xs font-medium text-[#171614] hover:border-[#144D3A] hover:text-[#144D3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Exportar planilha
                </button>
              </div>

              <div className="divide-y divide-[#ECEAE3]">
                {environmentRanking.map((env, index) => {
                  const barWidth =
                    env.count > 0
                      ? Math.max(Math.round((env.count / maxEnvCount) * 100), 6)
                      : 0;
                  return (
                    <div
                      key={env.id}
                      className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center gap-4"
                    >
                      <div className="flex items-center gap-3.5 sm:w-64 shrink-0">
                        <span className="font-mono tabular-nums text-xs text-[#78746C] w-5 shrink-0">
                          0{index + 1}
                        </span>
                        {env.image ? (
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#ECEAE3] shrink-0">
                            <ResilientImage
                              src={env.image}
                              alt={env.name}
                              title={env.shortName}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-[#F1EFE9] border border-[#E6E3DC] flex items-center justify-center text-xs font-serif text-[#5C5953] shrink-0">
                            +
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-[#171614] truncate">
                            {env.name}
                          </p>
                          <p className="text-xs text-[#78746C] truncate">
                            {index === 0 && env.count > 0
                              ? 'Maior procura no período'
                              : env.shortName}
                          </p>
                        </div>
                      </div>

                      <div className="flex-1 flex items-center gap-4">
                        <div className="flex-1 h-3 rounded-full bg-[#F1EFE9] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${barWidth}%`,
                              backgroundColor:
                                index === 0 && env.count > 0
                                  ? '#144D3A'
                                  : env.accentColor,
                            }}
                          />
                        </div>
                        <div className="w-24 text-right shrink-0 font-mono tabular-nums">
                          <span className="text-sm font-medium text-[#171614]">
                            {env.count}
                          </span>
                          <span className="text-xs text-[#78746C] ml-1.5">
                            ({env.percent}%)
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Turnos + Outros + Cidades */}
            <div className="lg:col-span-4 space-y-6">
              {/* Horários */}
              <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-medium text-[#171614]">
                    Movimento por turno
                  </h3>
                  <Calendar
                    className="w-4 h-4 text-[#78746C]"
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-3">
                  {timeOfDayBreakdown.map((slot) => (
                    <div key={slot.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#3B3935]">{slot.label}</span>
                        <span className="font-mono tabular-nums text-[#171614]">
                          {slot.count} ({slot.pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F1EFE9] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#925E18]"
                          style={{width: `${slot.count > 0 ? Math.max(slot.pct, 4) : 0}%`}}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Atividades em Outros */}
              <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 space-y-4">
                <h3 className="font-serif text-lg font-medium text-[#171614]">
                  Motivos em &ldquo;Outros&rdquo;
                </h3>
                {otherActivities.length === 0 ? (
                  <p className="text-xs text-[#5C5953] leading-relaxed">
                    Nenhuma visita classificada em Outros neste período. Quando
                    alguém vier para oficinas, feiras ou serviços, o motivo
                    aparecerá aqui.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#ECEAE3]">
                    {otherActivities.map((item) => (
                      <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                        <p className="text-sm text-[#171614] leading-snug">
                          {item.otherDetail}
                        </p>
                        <p className="text-xs text-[#78746C] mt-0.5">
                          {item.visitorName} ·{' '}
                          <span className="font-mono tabular-nums">
                            {item.dateFormatted} {item.timeFormatted.slice(0, 5)}
                          </span>
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Cidades */}
              <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-medium text-[#171614]">
                    Cidades dos frequentadores
                  </h3>
                  <Users className="w-4 h-4 text-[#78746C]" aria-hidden="true" />
                </div>
                {topCities.length === 0 ? (
                  <p className="text-xs text-[#5C5953]">
                    Sem cidades registradas.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#ECEAE3]">
                    {topCities.map((row) => (
                      <li
                        key={row.city}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between text-sm"
                      >
                        <span className="text-[#3B3935]">{row.city}</span>
                        <span className="font-mono tabular-nums text-xs text-[#5C5953]">
                          {row.count}{' '}
                          {row.count === 1 ? 'contato' : 'contatos'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
