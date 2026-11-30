import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({ value, size = 132 }) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [tooDense, setTooDense] = useState(false);

  useEffect(() => {
    let active = true;
    setTooDense(false);

    // Long packed workspace URLs (>220 chars) scan far more reliably on phones with 'L' ECC
    const eccLevel = value.length > 220 ? 'L' : 'M';

    QRCode.toString(value, {
      type: 'svg',
      margin: 2,
      width: size,
      errorCorrectionLevel: eccLevel,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (active) {
          setSvgMarkup(svg);
          setTooDense(false);
        }
      })
      .catch(() => {
        if (active) {
          setSvgMarkup('');
          setTooDense(true);
        }
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (tooDense) {
    return (
      <div
        className="inline-flex flex-col items-center justify-center text-center bg-[#F7F5F0] text-[#737068] p-3 rounded-lg border border-dashed border-[#D5D1C7] font-mono-tech text-[10px] leading-snug"
        style={{ width: size + 20, minHeight: Math.min(size + 20, 120) }}
      >
        <span>Board too large for single QR.</span>
        <span className="mt-1 text-[#141412]">Use Copy Link or Export .sutra.json below.</span>
      </div>
    );
  }

  if (!svgMarkup) return null;

  return (
    <div
      className="inline-flex items-center justify-center bg-white p-2.5 rounded-lg border border-[#E0DDD4] [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
      style={{ width: size + 20, height: size + 20 }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};
