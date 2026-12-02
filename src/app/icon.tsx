import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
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
          background: "#712b3b",
          color: "#f2f0e9",
          border: "3px solid #1c1e19",
          borderRadius: 12,
          fontSize: 30,
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontWeight: 700,
        }}
      >
        EA
      </div>
    ),
    size,
  );
}
