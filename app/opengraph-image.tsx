import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#08090b",
          gap: 28,
        }}
      >
        <svg width="140" height="140" viewBox="0 0 64 64">
          <path
            d="M14 30 L6 12 L28 12 L34 30 Z M34 30 L36 12 L58 12 L50 30 Z"
            fill="#26262b"
          />
          <path d="M14 30 L50 30 L50 58 L14 58 Z" fill="#0e0e10" />
          <path
            d="M14 30 L6 12 L28 12 L34 30 M34 30 L36 12 L58 12 L50 30 M14 30 L50 30 L50 58 L14 58 Z"
            fill="none"
            stroke="#f4f2ef"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d="M34 30 L41 37 L31 43 L43 51 L35 58"
            fill="none"
            stroke="#ff6a1f"
            strokeWidth={3.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            fontSize: 76,
            fontWeight: 700,
            color: "#f4f2ef",
            letterSpacing: -1,
          }}
        >
          box
          <svg width="26" height="72" viewBox="0 0 10 24" style={{ margin: "0 -4px 0 -6px" }}>
            <path
              d="M5 0 L8 6 L2 10 L9 16 L4 24"
              fill="none"
              stroke="#ff6a1f"
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span style={{ color: "#ff6a1f", transform: "translateY(7px) rotate(-3deg)" }}>cutter</span>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#a3a19c" }}>
          think outside the box
        </div>
      </div>
    ),
    size
  );
}
