import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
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
          background: "#712b3b",
          color: "#f2f0e9",
          fontSize: 82,
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontWeight: 700,
          letterSpacing: "-0.04em",
        }}
      >
        EA
      </div>
    ),
    size,
  );
}
