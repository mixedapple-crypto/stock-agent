import Anthropic from "@anthropic-ai/sdk";
import { AgentId, FinnhubData } from "@/types";

export const PARALLEL_AGENTS: AgentId[] = [
  "macro", "technical", "fundamental", "sentiment", "risk",
];

const BASE_RULES = `\n\n규칙:\n1. 반드시 제공된 데이터 내에서만 추론하라.\n2. 데이터에 없는 내용은 '데이터 없음'으로 명시하고 추측하지 마라.\n3. 응답은 한국어로, 불릿(•) 3~5개, 500자 이내.`;

export const AGENT_META: Record<AgentId, { name: string; emoji: string; color: string; bg: string; systemPrompt: string }> = {
  macro: {
    name: "거시경제 분석가", emoji: "🌍", color: "#378ADD", bg: "rgba(55,138,221,0.08)",
    systemPrompt: `당신은 거시경제 전문가입니다. GDP 성장률, 금리, 인플레이션, 환율 등 거시경제 지표 측면에서 분석합니다.${BASE_RULES}`,
  },
  technical: {
    name: "기술적 분석가", emoji: "📈", color: "#1D9E75", bg: "rgba(29,158,117,0.08)",
    systemPrompt: `당신은 기술적 분석 전문가입니다. 차트 패턴, 이동평균선, 거래량 등 기술적 지표를 활용합니다.${BASE_RULES}`,
  },
  fundamental: {
    name: "기본적 분석가", emoji: "📋", color: "#BA7517", bg: "rgba(186,117,23,0.08)",
    systemPrompt: `당신은 기본적 분석 전문가입니다. PER, PBR, ROE 등을 분석합니다.${BASE_RULES}`,
  },
  sentiment: {
    name: "시장심리 분석가", emoji: "🎭", color: "#E24B4A", bg: "rgba(226,75,74,0.08)",
    systemPrompt: `당신은 시장심리 전문가입니다. 최신 뉴스 바탕으로 뉴스 센티멘트를 분석합니다.${BASE_RULES}`,
  },
  risk: {
    name: "리스크 관리자", emoji: "🛡️", color: "#7F77DD", bg: "rgba(127,119,221,0.08)",
    systemPrompt: `당신은 리스크 관리자입니다. 시장 리스크, 신용 리스크 등을 분석합니다.${BASE_RULES}`,
  },
};

export const COORDINATOR_SYSTEM =
  "당신은 주식 분석 팀의 수석 코디네이터입니다.\n" +
  "주어진 금융 데이터와 사용자 쿼리를 분석하여, 5개 전문 에이전트(거시경제, 기술적, 기본적, 시장심리, 리스크)가 " +
  "집중해야 할 핵심 분석 방향을 하나의 지침으로 요약하세요.\n200자 이내, 한국어.";

export const SYNTHESIZER_SYSTEM =
  "당신은 수석 투자 전략가입니다. 여러 전문가의 분석을 종합하여 최종 투자 의견을 submit_verdict 도구로 제출하세요. " +
  "에이전트 간 의견이 충돌하는 경우 conflicts 필드에 반드시 기록하세요.";

export const VERDICT_TOOL: Anthropic.Tool = {
  name: "submit_verdict",
  description: "5개 에이전트 분석을 종합한 최종 투자 의견을 구조화된 형식으로 제출",
  input_schema: {
    type: "object",
    required: ["verdict", "confidence", "summary", "upside", "downside", "timeframe", "conflicts"],
    properties: {
      verdict: { type: "string", enum: ["매수", "보유", "매도", "관망"] },
      confidence: { type: "string", enum: ["높음", "보통", "낮음"] },
      summary: { type: "string", description: "2문장 이내 종합 의견" },
      upside: { type: "string", description: "주요 상승 촉매 요인" },
      downside: { type: "string", description: "주요 하락 위험 요인" },
      timeframe: { type: "string", enum: ["단기(1-3개월)", "중기(3-6개월)", "장기(6개월+)"] },
      conflicts: {
        type: "array",
        description: "의견이 충돌하는 에이전트 쌍 목록 (없으면 빈 배열)",
        items: {
          type: "object",
          required: ["agents", "reason"],
          properties: {
            agents: { type: "array", items: { type: "string" } },
            reason: { type: "string" },
          },
        },
      },
    },
  },
};

export function buildCoordinatorPrompt(query: string, data: FinnhubData | null): string {
  let ctx = `분석 요청: ${query}\n`;
  if (data) {
    ctx += `종목: ${data.symbol} | 현재가: ${data.quote.c} (${data.quote.dp?.toFixed(2)}%)\n`;
    ctx += `섹터: ${data.profile.finnhubIndustry ?? "-"}\n`;
    ctx += `PER: ${data.metrics.peTTM?.toFixed(1) ?? "-"} | Beta: ${data.metrics.beta?.toFixed(2) ?? "-"}\n`;
    if (data.news.length > 0) {
      ctx += "최근 뉴스:\n";
      data.news.slice(0, 2).forEach(n => { ctx += `• ${n.headline}\n`; });
    }
  }
  ctx += "\n이번 분석의 핵심 초점을 지침으로 정리해주세요.";
  return ctx;
}

export function buildAgentPrompt(
  agentId: AgentId,
  query: string,
  data: FinnhubData | null,
  guideline: string,
): string {
  let ctx = "";
  if (guideline) ctx += `[코디네이터 지침]\n${guideline}\n\n`;
  if (data) {
    ctx += `[Finnhub 실시간 데이터 — ${data.symbol}]\n`;
    ctx += `현재가: ${data.quote.c} | 변동: ${data.quote.dp?.toFixed(2)}%\n`;
    ctx += `섹터: ${data.profile.finnhubIndustry ?? "-"} | 시가총액: ${data.profile.marketCapitalization ? (data.profile.marketCapitalization / 1000).toFixed(1) + "B USD" : "-"}\n`;
    ctx += `PER(TTM): ${data.metrics.peTTM?.toFixed(1) ?? "-"} | ROE(TTM): ${data.metrics.roeTTM?.toFixed(1) ?? "-"}% | Beta: ${data.metrics.beta?.toFixed(2) ?? "-"}\n`;
    if (agentId === "sentiment" && data.news.length > 0) {
      ctx += "\n[최근 뉴스]\n";
      data.news.forEach((n, i) => { ctx += `${i + 1}. [${n.source}] ${n.headline}\n`; });
    }
  }
  return `분석 주제: ${query}\n\n${ctx}전문가 관점에서 분석해주세요.`;
}

export function buildSummaryPrompt(
  query: string,
  results: Record<string, string>,
  data: FinnhubData | null,
): string {
  let ctx = data ? `[현재가: ${data.quote.c}, 변동: ${data.quote.dp?.toFixed(2)}%]\n` : "";
  const combined = Object.entries(results)
    .map(([k, v]) => `[${k}]: ${v.slice(0, 400)}`)
    .join("\n\n");
  return `분석 주제: ${query} ${ctx}\n\n[에이전트 분석 결과]\n${combined}`;
}
