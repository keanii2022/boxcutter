import { ImageResponse } from 'next/og';

/** The home-screen icon for the free tools: the BoxCutter box on the portal orange. */
export function toolsIcon(px: number) {
  const glyph = Math.round(px * 0.56);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ff9a3c' }}>
        <svg width={glyph} height={glyph} viewBox="0 0 64 64">
          <path d="M14 30 L6 12 L28 12 L34 30 M34 30 L36 12 L58 12 L50 30 M14 30 L50 30 L50 58 L14 58 Z" fill="none" stroke="#160b00" strokeWidth="4.5" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    { width: px, height: px },
  );
}
