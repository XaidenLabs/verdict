import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Verdict - Trade uncertainty. Settle with certainty.";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-start",
          padding: "96px",
          backgroundColor: "#09090b",
          backgroundImage:
            "radial-gradient(circle at 75% 25%, rgba(168,85,247,0.35), transparent 55%), radial-gradient(circle at 15% 85%, rgba(129,140,248,0.3), transparent 55%)",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            marginBottom: 40,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "linear-gradient(135deg, #a855f7, #818cf8)",
              display: "flex",
            }}
          />
          <div style={{ fontSize: 40, fontWeight: 700, color: "white", letterSpacing: -1 }}>
            VERDICT
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 64,
            fontWeight: 700,
            color: "white",
            lineHeight: 1.15,
            letterSpacing: -2,
            maxWidth: 950,
          }}
        >
          <div>Trade uncertainty.</div>
          <div>Settle with certainty.</div>
        </div>
        <div
          style={{
            marginTop: 32,
            fontSize: 28,
            color: "rgba(255,255,255,0.65)",
            maxWidth: 820,
          }}
        >
          A program-enforced resolution layer for prediction markets on Solana.
        </div>
      </div>
    ),
    { ...size }
  );
}
