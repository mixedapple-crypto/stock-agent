import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Stock Agent Team",
  description: "Claude AI 기반 다중 에이전트 주식 분석 시스템",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body style={{ margin: 0, background: "#f8f8f8", fontFamily: "system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
