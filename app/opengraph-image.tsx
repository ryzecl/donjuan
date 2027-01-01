import { ImageResponse } from "next/og";

export const alt = "donjuan. Don't Just Use All Now";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0B051D",
          color: "#FFFFFF",
          padding: "72px",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: "48px",
            fontWeight: 700,
            letterSpacing: "-0.03em",
          }}
        >
          <span>donjuan</span>
          <span style={{ color: "#FFA8CD" }}>.</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={{ fontSize: "24px", color: "#FFD0E2", fontWeight: 500 }}>
            Don&apos;t Just Use All Now
          </div>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              maxWidth: "880px",
            }}
          >
            Taklukkan godaan, selamatkan tabungan.
          </div>
        </div>
        <div style={{ fontSize: "24px", color: "#E2E2E7" }}>
          Hitung sisa uang bebas setelah tabungan dan tagihan sebelum belanja.
        </div>
      </div>
    ),
    { ...size }
  );
}
