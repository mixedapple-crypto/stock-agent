export interface FinnhubQuote {
  c: number;   // current price
  d: number;   // change
  dp: number;  // change percent
  h: number;   // high
  l: number;   // low
  o: number;   // open
  pc: number;  // previous close
}

export interface FinnhubProfile {
  name: string;
  finnhubIndustry: string;
  marketCapitalization: number;
  currency: string;
  country: string;
  exchange: string;
  logo: string;
  weburl: string;
}

export interface FinnhubMetrics {
  peTTM: number;
  pbQuarterly: number;
  roeTTM: number;
  beta: number;
  "52WeekHigh": number;
  "52WeekLow": number;
  dividendYieldIndicatedAnnual: number;
  [key: string]: number | undefined;
}

export interface FinnhubNewsItem {
  headline: string;
  source: string;
  url: string;
  datetime: number;
  summary: string;
}

export interface FinnhubData {
  symbol: string;
  quote: FinnhubQuote;
  profile: FinnhubProfile;
  metrics: FinnhubMetrics;
  news: FinnhubNewsItem[];
}

export interface Verdict {
  verdict: "매수" | "보유" | "매도" | "관망";
  confidence: "높음" | "보통" | "낮음";
  summary: string;
  upside: string;
  downside: string;
  timeframe: "단기(1-3개월)" | "중기(3-6개월)" | "장기(6개월+)";
  conflicts: Array<{ agents: string[]; reason: string }>;
}

export type AgentId = "macro" | "technical" | "fundamental" | "sentiment" | "risk";
export type AgentStatus = "idle" | "pending" | "done" | "error";

export type SSEEvent =
  | { type: "finnhub_done"; data: FinnhubData }
  | { type: "coordinator_done"; guideline: string }
  | { type: "agent_start"; agentId: AgentId }
  | { type: "agent_done"; agentId: AgentId; output: string }
  | { type: "agent_error"; agentId: AgentId }
  | { type: "pipeline_error"; message: string }
  | { type: "summary_done"; verdict: Verdict };
