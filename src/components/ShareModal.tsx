import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  ExternalLink,
  X,
  QrCode,
  Users,
  Image as ImageIcon,
  Download,
  Upload,
  Wifi,
  Printer,
} from 'lucide-react';
import { CanvasNode, ThemeMode, Wire } from '../types/canvas';
import { encodeWorkspaceToHash } from '../utils/shareLink';
import { QrCodeSvg } from './QrCodeSvg';
import { sound } from '../utils/sound';

const CUSTOM_SHARE_ORIGIN_KEY = 'sutra_share_origin';

interface ShareModalProps {
  open: boolean;
  theme: ThemeMode;
  boardName: string;
  nodes: CanvasNode[];
  wires: Wire[];
  peerCount: number;
  onClose: () => void;
  onExportPng: () => void;
  onPrintReport?: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onNotify: (msg: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  open,
  theme,
  boardName,
  nodes,
  wires,
  peerCount,
  onClose,
  onExportPng,
  onPrintReport,
  onExportJson,
  onImportJson,
  onNotify,
}) => {
  const [encodedHash, setEncodedHash] = useState('');
  const [lanOrigins, setLanOrigins] = useState<string[]>([]);
  const [shareOrigin, setShareOrigin] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    setCopied(false);

    let active = true;

    encodeWorkspaceToHash(nodes, wires).then((hash) => {
      if (active) setEncodedHash(hash);
    });

    if (isLocalhost) {
      let savedOrigin = '';
      try {
        savedOrigin = localStorage.getItem(CUSTOM_SHARE_ORIGIN_KEY) || '';
      } catch {
        savedOrigin = '';
      }

      fetch('/__sutra_lan')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { origins?: string[] } | null) => {
          if (!active) return;
          const discovered = Array.isArray(data?.origins) ? data.origins : [];
          setLanOrigins(discovered);
          if (savedOrigin && /^https?:\/\//i.test(savedOrigin)) {
            setShareOrigin(savedOrigin.replace(/\/+$/, ''));
          } else if (discovered.length > 0) {
            setShareOrigin(discovered[0]);
          } else {
            setShareOrigin(window.location.origin);
          }
        })
        .catch(() => {
          if (!active) return;
          if (savedOrigin && /^https?:\/\//i.test(savedOrigin)) {
            setShareOrigin(savedOrigin.replace(/\/+$/, ''));
          } else {
            setShareOrigin(window.location.origin);
          }
        });
    } else {
      setShareOrigin(window.location.origin);
      setLanOrigins([]);
    }

    return () => {
      active = false;
    };
  }, [open, nodes, wires, isLocalhost]);

  if (!open) return null;

  const normalizedOrigin = /^https?:\/\//i.test(shareOrigin.trim())
    ? shareOrigin.trim().replace(/\/+$/, '')
    : typeof window !== 'undefined'
      ? window.location.origin
      : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const shareUrl = encodedHash ? `${normalizedOrigin}${pathname}${encodedHash}` : '';

  const isPaper = theme === 'paper';
  const panel = isPaper
    ? 'bg-[#FFFFFF] border-[#D5D1C7] text-[#141412]'
    : 'bg-[#161614] border-[#2E2E29] text-[#F2EFE9]';
  const muted = isPaper ? 'text-[#737068]' : 'text-[#8E8B82]';
  const subtle = isPaper ? 'bg-[#F7F5F0]' : 'bg-[#1F1F1C]';
  const borderCol = isPaper ? 'border-[#ECE9E1]' : 'border-[#242420]';

  const handleCopy = async () => {
    if (!shareUrl) return;
    let didCopy = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
        didCopy = true;
      }
    } catch {
      didCopy = false;
    }

    if (!didCopy) {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        didCopy = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        didCopy = false;
      }
    }

    if (didCopy) {
      sound.snap();
      setCopied(true);
      onNotify('Compressed workspace link copied');
      setTimeout(() => setCopied(false), 2000);
    } else {
      onNotify('Copy failed — copy link from input box');
    }
  };

  const updateCustomOrigin = (val: string) => {
    setShareOrigin(val);
    try {
      const cleaned = val.trim().replace(/\/+$/, '');
      if (/^https?:\/\//i.test(cleaned)) {
        localStorage.setItem(CUSTOM_SHARE_ORIGIN_KEY, cleaned);
      } else if (!cleaned) {
        localStorage.removeItem(CUSTOM_SHARE_ORIGIN_KEY);
      }
    } catch {}
  };

  const stillUsingLocalhost =
    /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(normalizedOrigin);

  return (
    <div
      onPointerDown={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-xl border shadow-2xl overflow-hidden ${panel}`}
      >
        <div className={`flex items-center justify-between px-5 py-3.5 border-b ${borderCol}`}>
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-4 h-4 text-[#E64815] shrink-0" />
            <span className="font-semibold text-sm truncate">Share &quot;{boardName}&quot;</span>
          </div>
          <button onClick={onClose} className={`p-1 rounded hover:text-[#E64815] ${muted}`}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="flex flex-col items-center text-center space-y-2.5">
            {shareUrl && <QrCodeSvg value={shareUrl} size={176} />}
            <div className="space-y-0.5">
              <p className="text-xs font-medium">
                Scan to open this board on mobile
              </p>
              <p className={`text-[11px] ${muted}`}>
                Packed directly in your browser ({shareUrl.length} chars)
              </p>
            </div>
          </div>

          {isLocalhost && (
            <div className={`p-3 rounded-lg border space-y-2 ${subtle} ${borderCol}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <Wifi className="w-3.5 h-3.5 text-[#18794E]" />
                  Local Dev Phone Host
                </span>
                <span className="font-mono-tech text-[9.5px] text-[#18794E]">
                  {stillUsingLocalhost ? 'NEEDS LAN IP FOR PHONE' : 'LAN READY'}
                </span>
              </div>

              <input
                value={shareOrigin}
                onChange={(e) => updateCustomOrigin(e.target.value)}
                placeholder="http://192.168.1.x:5173"
                className={`w-full font-mono-tech text-[11px] px-2.5 py-1.5 rounded border outline-none ${
                  isPaper ? 'bg-white border-[#D5D1C7]' : 'bg-[#161614] border-[#33332E]'
                }`}
              />

              {lanOrigins.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {lanOrigins.slice(0, 3).map((orig) => (
                    <button
                      key={orig}
                      onClick={() => updateCustomOrigin(orig)}
                      className={`px-2 py-0.5 rounded font-mono-tech text-[10px] border transition-colors ${
                        normalizedOrigin === orig
                          ? 'bg-[#18794E]/12 border-[#18794E] text-[#18794E]'
                          : `${borderCol} ${muted} hover:border-[#E64815]`
                      }`}
                    >
                      {orig.replace(/^https?:\/\//, '')}
                    </button>
                  ))}
                </div>
              )}

              {stillUsingLocalhost && (
                <p className="text-[10.5px] text-[#D97706] leading-snug">
                  Phones cannot reach <code>localhost</code>. Select or type your Wi-Fi LAN IP above (works automatically once deployed).
                </p>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              readOnly
              value={shareUrl}
              className={`flex-1 font-mono-tech text-[11px] px-3 py-2 rounded-lg border outline-none truncate ${subtle} ${borderCol}`}
            />
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E64815] text-white text-xs font-medium hover:opacity-90 shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>

          {/* Export PNG Blueprint & PDF Report */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={() => {
                sound.snap();
                onExportPng();
              }}
              className={`flex items-center justify-between p-3 rounded-lg border text-xs font-medium transition-colors ${subtle} ${borderCol} hover:border-[#E64815]`}
            >
              <span className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#E64815]" />
                <span>2x PNG Blueprint</span>
              </span>
              <span className={`font-mono-tech text-[9.5px] ${muted}`}>IMAGE</span>
            </button>

            {onPrintReport && (
              <button
                onClick={() => {
                  sound.snap();
                  onClose();
                  onPrintReport();
                }}
                className={`flex items-center justify-between p-3 rounded-lg border text-xs font-medium transition-colors ${subtle} ${borderCol} hover:border-[#18794E]`}
              >
                <span className="flex items-center gap-2">
                  <Printer className="w-4 h-4 text-[#18794E]" />
                  <span>Client Brief / PDF</span>
                </span>
                <span className={`font-mono-tech text-[9.5px] ${muted}`}>PRINT</span>
              </button>
            )}
          </div>

          {/* Local File Backup / Restore */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={() => {
                sound.click(640);
                onExportJson();
              }}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${subtle} ${borderCol} hover:border-[#E64815]`}
            >
              <Download className="w-3.5 h-3.5 text-[#E64815]" />
              <span>Export .sutra.json</span>
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${subtle} ${borderCol} hover:border-[#18794E]`}
            >
              <Upload className="w-3.5 h-3.5 text-[#18794E]" />
              <span>Import .sutra.json</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportJson(file);
                  e.target.value = '';
                  onClose();
                }
              }}
            />
          </div>

          {/* Local Same-Browser Live Mesh */}
          <div className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${subtle} ${borderCol}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <Users className="w-4 h-4 text-[#18794E] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium">
                  Local Tab Mirroring ({peerCount + 1} active)
                </div>
                <div className={`text-[11px] ${muted}`}>
                  Mirror edits &amp; cursors across tabs on this device
                </div>
              </div>
            </div>
            <button
              onClick={() => window.open(window.location.href, '_blank')}
              className={`self-start sm:self-auto flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors shrink-0 ${
                isPaper
                  ? 'bg-white border-[#D5D1C7] hover:border-[#E64815]'
                  : 'bg-[#161614] border-[#33332E] hover:border-[#E64815]'
              }`}
            >
              <span>Open 2nd Tab</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
