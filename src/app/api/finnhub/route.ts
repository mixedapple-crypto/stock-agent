import { NextRequest, NextResponse } from "next/server";
import { fetchFinnhubData } from "@/lib/finnhub";

// 서버사이드 Finnhub 프록시 — 클라이언트에서 직접 Finnhub 호출 금지
export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol");
  if (!symbol) {
    return NextResponse.json({ error: "symbol required" }, { status: 400 });
  }

  try {
    const data = await fetchFinnhubData(symbol.toUpperCase());
    return NextResponse.json(data, {
      headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate" }, // 5분 캐시
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to fetch" },
      { status: 500 }
    );
  }
}
