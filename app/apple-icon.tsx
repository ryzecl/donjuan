import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0B051D",
          borderRadius: "36px",
          color: "#FFFFFF",
          fontSize: "104px",
          fontWeight: 700,
          letterSpacing: "-0.05em",
        }}
      >
        <span>d</span>
        <span style={{ color: "#FFA8CD" }}>.</span>
      </div>
    ),
    { ...size }
  );
}
