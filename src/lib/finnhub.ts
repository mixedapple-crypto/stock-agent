import { FinnhubData } from "@/types";

// 서버사이드 전용 — 클라이언트에서 직접 호출 금지
export async function fetchFinnhubData(ticker: string): Promise<FinnhubData> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) throw new Error("FINNHUB_API_KEY not set");

  const toDate = new Date().toISOString().split("T")[0];
  const fromDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

  const [quoteRes, profileRes, metricsRes, newsRes] = await Promise.allSettled([
    fetch(`https://finnhub.io/api/v1/quote?symbol=${ticker}&token=${key}`),
    fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${ticker}&token=${key}`),
    fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${ticker}&metric=all&token=${key}`),
    fetch(`https://finnhub.io/api/v1/company-news?symbol=${ticker}&from=${fromDate}&to=${toDate}&token=${key}`),
  ]);

  const parse = async (r: PromiseSettledResult<Response>, fallback: unknown) => {
    if (r.status === "rejected") return fallback;
    try { return await r.value.json(); } catch { return fallback; }
  };

  const quote = await parse(quoteRes, {});
  const profile = await parse(profileRes, {});
  const metricsRaw = await parse(metricsRes, {});
  const newsRaw = await parse(newsRes, []);

  return {
    symbol: ticker,
    quote,
    profile,
    metrics: metricsRaw?.metric ?? {},
    news: Array.isArray(newsRaw) ? newsRaw.slice(0, 3) : [],
  };
}
