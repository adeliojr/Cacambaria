import {useEffect, useState} from 'react';
import QRCode from 'qrcode';
import {Check, Copy, Download, Printer} from 'lucide-react';
import {ATELIER_HERO_IMAGE, ENVIRONMENTS} from '../data/environments';
import {ResilientImage} from './ResilientImage';

export function QrCodePosterView() {
  const defaultUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/\/gestao\/?$/, '/')}`
      : 'https://cacambaria-checkin.vercel.app/';

  const [targetUrl, setTargetUrl] = useState(defaultUrl);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const urlToEncode = targetUrl.trim() || defaultUrl;
    QRCode.toDataURL(urlToEncode, {
      width: 480,
      margin: 2,
      color: {
        dark: '#171614',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [targetUrl, defaultUrl]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl.trim() || defaultUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = 'qrcode-cacambaria-checkin.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintPoster = () => {
    window.print();
  };

  return (
    <div className="space-y-8">
      <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E3DC]">
        <div className="space-y-1.5">
          <p className="text-xs text-[#5C5953]">
            Sinalização para o atelier · Caçambaria
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#171614]">
            QR Code para espalhar pelo espaço
          </h1>
          <p className="text-sm text-[#5C5953] max-w-2xl">
            Imprima o cartaz ou baixe apenas o QR Code em alta definição para
            colocar na entrada, no café, na biblioteca, na laje e no estúdio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!qrDataUrl}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#D4CFC4] bg-white text-sm font-medium text-[#171614] hover:border-[#144D3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Baixar QR (PNG)
          </button>
          <button
            type="button"
            onClick={handlePrintPoster}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#144D3A] text-white text-sm font-semibold hover:bg-[#0F3D2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Imprimir cartaz
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Controls Column */}
        <div className="no-print lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 space-y-4">
            <h2 className="font-serif text-xl font-medium text-[#171614]">
              Link de destino do QR Code
            </h2>
            <p className="text-xs text-[#5C5953] leading-relaxed">
              O parâmetro <span className="font-mono">?modo=checkin</span> abre
              o aplicativo diretamente na pergunta de cadastro do visitante, sem
              distrações. Se publicar o app em um endereço fixo, cole o link
              abaixo.
            </p>
            <div className="space-y-2.5">
              <label
                htmlFor="qr-target-url"
                className="block text-xs font-medium text-[#171614]"
              >
                Endereço do check-in
              </label>
              <input
                id="qr-target-url"
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#D4CFC4] bg-[#FDFCFA] px-3.5 py-2 font-mono text-xs text-[#171614] focus:border-[#144D3A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#144D3A]/15"
              />
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-lg border border-[#D4CFC4] text-xs font-medium text-[#171614] hover:border-[#144D3A] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5 text-[#144D3A]"
                      aria-hidden="true"
                    />
                    Link copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copiar link
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 space-y-3">
            <h3 className="font-serif text-lg font-medium text-[#171614]">
              Onde posicionar no atelier
            </h3>
            <ul className="space-y-2 text-sm text-[#5C5953]">
              <li>01. Portão de entrada e recepção do pátio</li>
              <li>02. Balcão do Passarinhando Café</li>
              <li>03. Mesa central da Biblioteca Eu Passarinho</li>
              <li>04. Acesso ao Cinema na Laje e Estúdio Wilson Moraes</li>
            </ul>
          </div>
        </div>

        {/* Printable Editorial Poster Preview */}
        <div className="lg:col-span-7 flex justify-center">
          <div className="print-only-poster w-full max-w-[540px] rounded-2xl border border-[#E6E3DC] bg-white overflow-hidden shadow-sm">
            <div className="relative h-44 overflow-hidden bg-[#171614]">
              <ResilientImage
                src={ATELIER_HERO_IMAGE}
                alt="Pátio do atelier Caçambaria"
                title="Caçambaria"
                className="w-full h-full object-cover opacity-80"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#141311]/85 via-[#141311]/35 to-transparent"
              />
              <div className="absolute bottom-5 left-6 right-6 text-white">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#E6DFD1]">
                  Atelier e Casa Cultural
                </p>
                <h2 className="font-serif text-3xl font-medium mt-1">
                  Caçambaria
                </h2>
              </div>
            </div>

            <div className="p-8 text-center space-y-6">
              <div className="space-y-2">
                <h3 className="font-serif text-2xl font-medium text-[#171614]">
                  Registre sua visita
                </h3>
                <p className="text-sm text-[#5C5953] max-w-sm mx-auto leading-relaxed">
                  Aponte a câmera do celular para o código abaixo, confirme seu
                  cadastro e conte qual ambiente veio visitar hoje.
                </p>
              </div>

              <div className="inline-flex items-center justify-center p-4 rounded-2xl border border-[#E6E3DC] bg-white">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code para check-in de visitantes da Caçambaria"
                    className="w-56 h-56 block"
                  />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center text-xs text-[#78746C]">
                    Gerando QR Code...
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#ECEAE3] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#5C5953]">
                {ENVIRONMENTS.slice(0, 4).map((env, idx) => (
                  <span key={env.id} className="inline-flex items-center gap-3">
                    <span>{env.name}</span>
                    {idx < 3 && <span aria-hidden="true">·</span>}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
