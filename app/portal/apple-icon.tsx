import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

// Full-bleed orange: iOS rounds the corners itself, and transparent corners would show as black.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(160deg, #ffb866, #ff9a3c)',
        }}
      >
        <svg width="112" height="112" viewBox="0 0 24 24" fill="none" stroke="#160b00" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7.5 12 4l8 3.5v9L12 20l-8-3.5zM4 7.5l8 3.5 8-3.5M12 11v9" />
        </svg>
      </div>
    ),
    size,
  );
}
