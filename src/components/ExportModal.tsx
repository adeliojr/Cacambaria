import {useState} from 'react';
import {Check, ChevronDown, ChevronUp, Copy, Download, FileSpreadsheet, X} from 'lucide-react';
import {VisitRecord, Visitor} from '../types';
import {
  buildVisitorsCsv,
  buildVisitorsTsv,
  buildVisitsCsv,
  buildVisitsTsv,
  downloadTextFile,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
} from '../utils/formatters';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  visitors: Visitor[];
  visits: VisitRecord[];
  webhookUrl: string;
  onSaveWebhookUrl: (url: string) => void;
  onNotify: (message: string) => void;
}

export function ExportModal({
  isOpen,
  onClose,
  visitors,
  visits,
  webhookUrl,
  onSaveWebhookUrl,
  onNotify,
}: ExportModalProps) {
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const [showWebhookSection, setShowWebhookSection] = useState(
    Boolean(webhookUrl)
  );
  const [draftWebhook, setDraftWebhook] = useState(webhookUrl);

  if (!isOpen) return null;

  const todayStamp = new Date().toISOString().slice(0, 10);

  const handleDownloadVisitors = () => {
    const csv = buildVisitorsCsv(visitors, visits);
    downloadTextFile(
      `cacambaria-cadastros-${todayStamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    onNotify('Planilha de cadastros (.csv) baixada.');
  };

  const handleDownloadVisits = () => {
    const csv = buildVisitsCsv(visits);
    downloadTextFile(
      `cacambaria-visitas-${todayStamp}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    onNotify('Planilha de visitas (.csv) baixada.');
  };

  const handleCopyTsv = async (kind: 'cadastros' | 'visitas') => {
    const content =
      kind === 'cadastros'
        ? buildVisitorsTsv(visitors, visits)
        : buildVisitsTsv(visits);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedTarget(kind);
      onNotify(
        `Tabela de ${kind} copiada — cole (Ctrl+V) direto na célula A1 do Google Sheets.`
      );
      window.setTimeout(() => setCopiedTarget(null), 2200);
    } catch {
      onNotify('Não foi possível copiar automaticamente. Use o botão Baixar CSV.');
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
      setCopiedTarget('script');
      onNotify('Código do Google Apps Script copiado.');
      window.setTimeout(() => setCopiedTarget(null), 2200);
    } catch {
      onNotify('Não foi possível copiar o script.');
    }
  };

  const handleSaveWebhook = () => {
    onSaveWebhookUrl(draftWebhook.trim());
    onNotify(
      draftWebhook.trim()
        ? 'Link de envio automático salvo.'
        : 'Envio automático desativado.'
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#E6E3DC] bg-white shadow-xl overflow-hidden my-auto">
        <div className="flex items-start justify-between gap-4 p-6 border-b border-[#ECEAE3]">
          <div className="space-y-1">
            <h2
              id="export-modal-title"
              className="font-serif text-2xl font-medium text-[#171614]"
            >
              Exportar para planilha
            </h2>
            <p className="text-xs text-[#5C5953]">
              {visitors.length}{' '}
              {visitors.length === 1 ? 'cadastro' : 'cadastros'} ·{' '}
              {visits.length} {visits.length === 1 ? 'visita' : 'visitas'}{' '}
              prontos para Planilhas Google ou Excel.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de exportação"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#5C5953] hover:text-[#171614] hover:bg-[#F9F8F5] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Option 1: CSV Downloads */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#171614]">
              <FileSpreadsheet
                className="w-4 h-4 text-[#144D3A]"
                aria-hidden="true"
              />
              <span>Baixar arquivos CSV (abrir ou importar no Google Sheets)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDownloadVisitors}
                className="min-h-[48px] px-4 py-3 rounded-xl border border-[#D4CFC4] bg-[#F9F8F5] hover:border-[#144D3A] hover:bg-white text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div>
                  <span className="block text-sm font-medium text-[#171614]">
                    Cadastros (.csv)
                  </span>
                  <span className="block text-xs text-[#5C5953] font-mono tabular-nums">
                    {visitors.length} linhas
                  </span>
                </div>
                <Download
                  className="w-4 h-4 text-[#144D3A] shrink-0"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={handleDownloadVisits}
                className="min-h-[48px] px-4 py-3 rounded-xl border border-[#D4CFC4] bg-[#F9F8F5] hover:border-[#144D3A] hover:bg-white text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div>
                  <span className="block text-sm font-medium text-[#171614]">
                    Visitas e horários (.csv)
                  </span>
                  <span className="block text-xs text-[#5C5953] font-mono tabular-nums">
                    {visits.length} linhas
                  </span>
                </div>
                <Download
                  className="w-4 h-4 text-[#144D3A] shrink-0"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Option 2: Direct Copy-Paste into Google Sheets */}
          <div className="pt-4 border-t border-[#ECEAE3] space-y-3">
            <p className="text-sm font-semibold text-[#171614]">
              Copiar e colar direto na Planilha Google
            </p>
            <p className="text-xs text-[#5C5953] leading-relaxed">
              Copia as colunas separadas por tabulação. Basta abrir sua planilha
              no Google Sheets, clicar na célula A1 e pressionar Ctrl+V.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleCopyTsv('cadastros')}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#D4CFC4] bg-white text-xs font-medium text-[#171614] hover:border-[#144D3A] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedTarget === 'cadastros' ? (
                  <Check
                    className="w-3.5 h-3.5 text-[#144D3A]"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Copiar aba Cadastros
              </button>
              <button
                type="button"
                onClick={() => handleCopyTsv('visitas')}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#D4CFC4] bg-white text-xs font-medium text-[#171614] hover:border-[#144D3A] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedTarget === 'visitas' ? (
                  <Check
                    className="w-3.5 h-3.5 text-[#144D3A]"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Copiar aba Visitas
              </button>
            </div>
          </div>

          {/* Option 3: Optional Google Apps Script Webhook (no OAuth required) */}
          <div className="pt-4 border-t border-[#ECEAE3] space-y-3">
            <button
              type="button"
              onClick={() => setShowWebhookSection((v) => !v)}
              className="w-full flex items-center justify-between gap-3 text-left py-1 cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-[#171614]">
                  Envio automático opcional via Apps Script
                </p>
                <p className="text-xs text-[#5C5953]">
                  Conecte sua própria planilha colando a URL de um Web App do
                  Google Apps Script.
                </p>
              </div>
              {showWebhookSection ? (
                <ChevronUp
                  className="w-4 h-4 text-[#5C5953] shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  className="w-4 h-4 text-[#5C5953] shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>

            {showWebhookSection && (
              <div className="rounded-xl border border-[#E6E3DC] bg-[#F9F8F5] p-4 space-y-3">
                <label
                  htmlFor="webhook-url"
                  className="block text-xs font-medium text-[#171614]"
                >
                  URL do Web App (Apps Script)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="webhook-url"
                    type="url"
                    value={draftWebhook}
                    onChange={(e) => setDraftWebhook(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 min-h-[42px] rounded-lg border border-[#D4CFC4] bg-white px-3 py-2 font-mono text-xs text-[#171614] placeholder:font-sans placeholder:text-[#8E8A82] focus:border-[#144D3A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveWebhook}
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-[#144D3A] text-white text-xs font-semibold hover:bg-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Salvar URL
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-[#5C5953]">
                    Na sua planilha: Extensões → Apps Script → cole o código e
                    implante como App da Web.
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#144D3A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedTarget === 'script' ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copiar script
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#ECEAE3] bg-[#FAF9F6] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#171614] text-white text-sm font-medium hover:bg-[#2E2C28] transition-colors whitespace-nowrap cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
