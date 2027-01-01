import { ImageResponse } from "next/og";

export const size = {
  width: 32,
  height: 32,
};

export const contentType = "image/png";

export default function Icon() {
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
          borderRadius: "8px",
          color: "#FFFFFF",
          fontSize: "21px",
          fontWeight: 700,
          letterSpacing: "-0.04em",
        }}
      >
        <span>d</span>
        <span style={{ color: "#FFA8CD" }}>.</span>
      </div>
    ),
    { ...size }
  );
}
