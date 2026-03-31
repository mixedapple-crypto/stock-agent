import Anthropic from "@anthropic-ai/sdk";

export const TICKER_MAP: Record<string, string> = {
  "애플": "AAPL",
  "인텔": "INTC",
  "테슬라": "TSLA",
  "엔비디아": "NVDA",
  "마이크로소프트": "MSFT",
  "구글": "GOOGL",
  "알파벳": "GOOGL",
  "아마존": "AMZN",
  "메타": "META",
  "넷플릭스": "NFLX",
  "에이엠디": "AMD",
  "삼성전자": "005930.KS",
  "SK하이닉스": "000660.KS",
  "현대차": "005380.KS",
  "카카오": "035720.KS",
  "네이버": "035420.KS",
  "LG에너지솔루션": "373220.KS",
  "셀트리온": "068270.KS",
};

// 로컬 매핑 → 정규식 → Claude Fallback 순서
export async function extractTicker(query: string): Promise<string | null> {
  // 1. 로컬 매핑
  const upperQuery = query.toUpperCase();
  for (const [korName, ticker] of Object.entries(TICKER_MAP)) {
    if (upperQuery.includes(korName.toUpperCase())) return ticker;
  }

  // 2. 정규식 (명시적 티커)
  const matches = query.toUpperCase().match(/\b([A-Z]{2,5}(?:[\.\-][A-Z]{1,2})?|[0-9]{6})\b/g);
  if (matches) {
    const filtered = matches.filter(t => !["THE", "AND", "FOR", "AI", "TO"].includes(t));
    if (filtered.length > 0) {
      const t = filtered[0];
      // 한국 6자리 숫자 → .KS 자동 부착
      if (t.length === 6 && !isNaN(Number(t))) return `${t}.KS`;
      return t;
    }
  }

  // 3. Claude Fallback
  try {
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const res = await anthropic.messages.create({
      model: "claude-sonnet-4-5",
      max_tokens: 20,
      temperature: 0,
      system: "사용자 입력에서 주식 티커를 추출하세요. 미국은 대문자 알파벳, 한국은 6자리 숫자+.KS/.KQ. 티커만 출력. 없으면 NONE.",
      messages: [{ role: "user", content: query }],
    });
    const text = res.content[0].type === "text" ? res.content[0].text.trim().toUpperCase() : "";
    if (text && !text.includes("NONE")) {
      const clean = text.replace(/[^A-Z0-9.]/g, "");
      return clean || null;
    }
  } catch {}

  return null;
}
