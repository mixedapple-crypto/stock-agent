"use client";

import { useState, useRef } from "react";
import { AgentId, AgentStatus, FinnhubData, SSEEvent, Verdict } from "@/types";
import { AGENT_META, PARALLEL_AGENTS } from "@/lib/agents";

const PRESETS = [
  "삼성전자 (005930) 투자 분석",
  "애플 (AAPL) 향후 실적 전망",
  "엔비디아 (NVDA) AI 반도체 섹터 전망",
  "테슬라 (TSLA) 최신 동향 및 기술적 분석",
  "인텔 (INTC) 실적 및 턴어라운드 분석",
];

const VERDICT_STYLES = {
  매수: { bg: "#e6f7ef", color: "#0a6640" },
  보유: { bg: "#fff7e0", color: "#7a5400" },
  매도: { bg: "#fdecea", color: "#9b1c1c" },
  관망: { bg: "#e8f0fc", color: "#1a4fa0" },
};

function Spinner() {
  return (
    <span style={{
      display: "inline-block", width: 13, height: 13,
      border: "1.5px solid #ccc", borderTopColor: "#555",
      borderRadius: "50%", animation: "spin 0.8s linear infinite",
      verticalAlign: "middle", marginRight: 6,
    }} />
  );
}

function ConflictBadge({ conflicts }: { conflicts?: Verdict["conflicts"] }) {
  if (!conflicts || conflicts.length === 0) return null;
  const tip = conflicts.map(c => `${c.agents?.join(" vs ")}: ${c.reason}`).join("\n");
  return (
    <span title={tip} style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      padding: "2px 8px", borderRadius: 10,
      background: "rgba(226,75,74,0.1)", border: "0.5px solid #E24B4A",
      fontSize: 11, color: "#E24B4A", fontWeight: 500, marginLeft: 8, cursor: "help",
    }}>
      ⚡ {conflicts.length}건 의견 충돌
    </span>
  );
}

function HitlWarning({ show, reason, onDismiss }: { show: boolean; reason: string; onDismiss: () => void }) {
  if (!show) return null;
  return (
    <div style={{ background: "#fff8e1", border: "1px solid #f5c518", borderRadius: 10, padding: "12px 16px", marginBottom: 12, display: "flex", alignItems: "flex-start", gap: 10 }}>
      <span style={{ fontSize: 18, flexShrink: 0 }}>⚠️</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 13, color: "#7a5400", marginBottom: 3 }}>Human-in-the-Loop 경고</div>
        <div style={{ fontSize: 12, color: "#555", lineHeight: 1.55 }}>{reason}</div>
      </div>
      <button onClick={onDismiss} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16, color: "#bbb", padding: 0 }}>✕</button>
    </div>
  );
}

function AgentCard({ agentId, status, output }: { agentId: AgentId; status: AgentStatus; output?: string }) {
  const meta = AGENT_META[agentId];
  return (
    <div style={{ border: "0.5px solid #e0e0e0", borderRadius: 12, overflow: "hidden", marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", background: meta.bg, borderBottom: "0.5px solid #e0e0e0" }}>
        <span style={{ fontSize: 16 }}>{meta.emoji}</span>
        <span style={{ fontWeight: 500, fontSize: 13 }}>{meta.name}</span>
        <span style={{ marginLeft: "auto", fontSize: 11, color: status === "done" ? "#1D9E75" : status === "pending" ? "#BA7517" : status === "error" ? "#E24B4A" : "#999" }}>
          {status === "done" ? "✓ 완료" : status === "pending" ? "분석 중..." : status === "error" ? "✗ 오류" : "대기"}
        </span>
      </div>
      <div style={{ padding: 14, background: "#fff", fontSize: 13, lineHeight: 1.7, color: "#222" }}>
        {status === "idle" && <span style={{ color: "#aaa" }}>준비 중...</span>}
        {status === "pending" && <><Spinner />분석 중입니다...</>}
        {status === "done" && output && <div style={{ whiteSpace: "pre-wrap" }}>{output}</div>}
        {status === "error" && <span style={{ color: "#E24B4A" }}>분석 중 오류가 발생했습니다.</span>}
      </div>
    </div>
  );
}

function SummaryCard({ verdict, loading, conflicts }: { verdict: Verdict | null; loading: boolean; conflicts: Verdict["conflicts"] }) {
  if (loading) {
    return (
      <div style={{ background: "#f5f5f5", borderRadius: 12, padding: 14, marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.04em", color: "#888", marginBottom: 8 }}>종합 의견 (수석 전략가)</div>
        <Spinner /><span style={{ fontSize: 13, color: "#999" }}>전문가 분석 완료 후 생성됩니다...</span>
      </div>
    );
  }
  if (!verdict) return null;
  const vs = VERDICT_STYLES[verdict.verdict] ?? VERDICT_STYLES["관망"];
  return (
    <div style={{ background: "#f5f5f5", borderRadius: 12, padding: 14, marginBottom: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.04em", color: "#888", marginBottom: 10 }}>종합 의견 (수석 전략가)</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <span style={{ padding: "3px 12px", borderRadius: 12, fontSize: 13, fontWeight: 500, background: vs.bg, color: vs.color }}>{verdict.verdict}</span>
        <span style={{ fontSize: 12, color: "#888" }}>신뢰도: {verdict.confidence} | {verdict.timeframe}</span>
        <ConflictBadge conflicts={conflicts} />
      </div>
      <p style={{ fontSize: 13, lineHeight: 1.65, marginBottom: 12, color: "#222" }}>{verdict.summary}</p>
      <div style={{ display: "flex", gap: 8 }}>
        {[
          { label: "상승 요인", val: verdict.upside, color: "#1D9E75" },
          { label: "하락 요인", val: verdict.downside, color: "#E24B4A" },
        ].map(({ label, val, color }) => (
          <div key={label} style={{ flex: 1, background: "#fff", border: "0.5px solid #e0e0e0", borderRadius: 8, padding: "8px 10px" }}>
            <div style={{ fontSize: 10, color: "#999", marginBottom: 3 }}>{label}</div>
            <div style={{ fontSize: 12, color }}>{val}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Page() {
  const [query, setQuery] = useState("");
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);

  const [finnhubData, setFinnhubData] = useState<FinnhubData | null>(null);
  const [guideline, setGuideline] = useState<string | null>(null);
  const [agentStatus, setAgentStatus] = useState<Record<AgentId, AgentStatus>>({} as Record<AgentId, AgentStatus>);
  const [agentOutput, setAgentOutput] = useState<Record<AgentId, string>>({} as Record<AgentId, string>);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [showHitl, setShowHitl] = useState(false);
  const [hitlReason, setHitlReason] = useState("");
  const [conflicts, setConflicts] = useState<Verdict["conflicts"]>([]);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const runAnalysis = async () => {
    const q = query.trim();
    if (!q || running) return;

    // Reset state
    setRunning(true);
    setStarted(true);
    setFinnhubData(null);
    setGuideline(null);
    setVerdict(null);
    setSummaryLoading(true);
    setShowHitl(false);
    setHitlReason("");
    setConflicts([]);
    setPipelineError(null);
    setAgentOutput({} as Record<AgentId, string>);
    setAgentStatus(
      Object.fromEntries(PARALLEL_AGENTS.map(id => [id, "idle"])) as Record<AgentId, AgentStatus>
    );

    abortRef.current = new AbortController();

    try {
      const res = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
        signal: abortRef.current.signal,
      });

      if (!res.ok || !res.body) throw new Error("Stream failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          let event: SSEEvent;
          try { event = JSON.parse(line.slice(6)); } catch { continue; }
          handleEvent(event);
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setPipelineError((e as Error).message);
      }
    } finally {
      setRunning(false);
      setSummaryLoading(false);
    }
  };

  const handleEvent = (event: SSEEvent) => {
    switch (event.type) {
      case "finnhub_done":
        setFinnhubData(event.data);
        break;
      case "coordinator_done":
        setGuideline(event.guideline);
        break;
      case "agent_start":
        setAgentStatus(prev => ({ ...prev, [event.agentId]: "pending" }));
        break;
      case "agent_done":
        setAgentStatus(prev => ({ ...prev, [event.agentId]: "done" }));
        setAgentOutput(prev => ({ ...prev, [event.agentId]: event.output }));
        break;
      case "agent_error":
        setAgentStatus(prev => ({ ...prev, [event.agentId]: "error" }));
        break;
      case "pipeline_error":
        setPipelineError(event.message);
        setSummaryLoading(false);
        break;
      case "summary_done": {
        setVerdict(event.verdict);
        setSummaryLoading(false);
        // HITL check
        if (event.verdict.verdict === "매도" || event.verdict.confidence === "낮음") {
          setShowHitl(true);
          setHitlReason(
            event.verdict.verdict === "매도"
              ? "AI가 매도 의견을 제시했습니다. 전문가 의견을 병행 확인하세요."
              : "분석 확신도가 낮습니다. 추가 정보 수집을 권장합니다."
          );
        }
        if (event.verdict.conflicts?.length > 0) {
          setConflicts(event.verdict.conflicts);
        }
        break;
      }
    }
  };

  return (
    <div style={{ maxWidth: 740, margin: "24px auto", background: "#fff", borderRadius: 16, border: "0.5px solid #e0e0e0", overflow: "hidden" }}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div style={{ padding: "18px 20px 14px", borderBottom: "0.5px solid #e0e0e0" }}>
        <div style={{ fontSize: 17, fontWeight: 500, marginBottom: 3 }}>📊 Stock Agent Team</div>
        <div style={{ fontSize: 12, color: "#888" }}>Claude AI 다중 에이전트 주식 분석 — Vercel 서버리스</div>
      </div>

      {/* Agent pills */}
      <div style={{ display: "flex", gap: 7, padding: "12px 20px", borderBottom: "0.5px solid #e0e0e0", flexWrap: "wrap" }}>
        {PARALLEL_AGENTS.map(id => {
          const m = AGENT_META[id];
          return (
            <div key={id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 13px", borderRadius: 20, border: `0.5px solid ${m.color}`, background: m.bg, color: m.color, fontSize: 12, fontWeight: 500 }}>
              <span style={{ fontSize: 14 }}>{m.emoji}</span>{m.name}
            </div>
          );
        })}
      </div>

      {/* Search */}
      <div style={{ padding: "12px 20px", borderBottom: "0.5px solid #e0e0e0" }}>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Enter" && runAnalysis()}
            placeholder="분석할 주식, 섹터, 또는 경제 이슈를 입력하세요"
            disabled={running}
            style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: "0.5px solid #ccc", fontSize: 13, outline: "none", color: "#222", background: running ? "#fafafa" : "#fff" }}
          />
          <button
            onClick={runAnalysis}
            disabled={running || !query.trim()}
            style={{ padding: "8px 18px", borderRadius: 8, border: "0.5px solid #ccc", background: running ? "#f0f0f0" : "#fff", fontSize: 13, fontWeight: 500, cursor: running ? "not-allowed" : "pointer", color: running ? "#aaa" : "#222", whiteSpace: "nowrap" }}
          >
            {running ? "분석 중..." : "분석 시작 ↗"}
          </button>
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
          {PRESETS.map(p => (
            <button key={p} onClick={() => setQuery(p)} disabled={running} style={{ padding: "3px 10px", borderRadius: 12, border: "0.5px solid #ddd", background: "transparent", fontSize: 11, color: "#888", cursor: "pointer" }}>
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      <div style={{ padding: "16px 20px", maxHeight: 600, overflowY: "auto" }}>
        {!started ? (
          <div style={{ textAlign: "center", padding: "48px 16px", color: "#aaa" }}>
            <div style={{ fontSize: 40, marginBottom: 12, opacity: 0.5 }}>📊</div>
            <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 6, color: "#555" }}>에이전트 팀이 준비되었습니다</div>
            <div style={{ fontSize: 13, lineHeight: 1.6 }}>
              코디네이터 → 5개 병렬 분석 → 수석 전략가 종합<br />
              Claude AI + Finnhub 실시간 데이터
            </div>
          </div>
        ) : (
          <>
            {/* Finnhub data */}
            {finnhubData?.quote && (
              <div style={{ background: "#e8f4fd", borderRadius: 10, padding: "12px 16px", marginBottom: 12, border: "1px solid #cce5ff" }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#0056b3", marginBottom: 6, display: "flex", justifyContent: "space-between" }}>
                  <span>⚡ Finnhub ({finnhubData.symbol})</span>
                  <span style={{ fontWeight: 400, color: "#555" }}>{finnhubData.profile?.finnhubIndustry || "—"}</span>
                </div>
                <div style={{ fontSize: 12, color: "#333", display: "flex", gap: 16, flexWrap: "wrap" }}>
                  <span>
                    <strong>현재가:</strong>{" "}
                    {finnhubData.symbol.endsWith(".KS") ? "₩" : "$"}{finnhubData.quote.c}{" "}
                    <span style={{ color: finnhubData.quote.dp > 0 ? "#1D9E75" : "#E24B4A" }}>
                      ({finnhubData.quote.dp?.toFixed(2)}%)
                    </span>
                  </span>
                  <span><strong>PER:</strong> {finnhubData.metrics?.peTTM?.toFixed(1) ?? "—"}</span>
                  <span><strong>ROE:</strong> {finnhubData.metrics?.roeTTM?.toFixed(1) ?? "—"}%</span>
                  <span><strong>Beta:</strong> {finnhubData.metrics?.beta?.toFixed(2) ?? "—"}</span>
                </div>
              </div>
            )}

            {/* Coordinator */}
            {running && !guideline && (
              <div style={{ fontSize: 12, color: "#C9A84C", marginBottom: 10, padding: "6px 10px", background: "rgba(201,168,76,0.06)", borderRadius: 6, border: "0.5px solid rgba(201,168,76,0.25)" }}>
                <Spinner /> 👑 코디네이터 지침 생성 중...
              </div>
            )}
            {guideline && (
              <div style={{ fontSize: 12, color: "#7a5400", marginBottom: 12, padding: "8px 12px", background: "rgba(201,168,76,0.08)", borderRadius: 8, border: "0.5px solid rgba(201,168,76,0.3)", lineHeight: 1.55 }}>
                <span style={{ fontWeight: 600, marginRight: 6 }}>👑 코디네이터:</span>{guideline}
              </div>
            )}

            {/* Pipeline error */}
            {pipelineError && (
              <div style={{ background: "#fdecea", border: "1px solid #f5c6cb", borderRadius: 10, padding: "10px 14px", marginBottom: 12, fontSize: 13, color: "#9b1c1c" }}>
                ✗ {pipelineError}
              </div>
            )}

            {/* HITL warning */}
            <HitlWarning show={showHitl} reason={hitlReason} onDismiss={() => setShowHitl(false)} />

            {/* Summary */}
            <SummaryCard verdict={verdict} loading={summaryLoading} conflicts={conflicts} />

            {/* Agent cards */}
            {PARALLEL_AGENTS.map(id => (
              <AgentCard key={id} agentId={id} status={agentStatus[id] ?? "idle"} output={agentOutput[id]} />
            ))}

            {/* Disclaimer */}
            <div style={{ fontSize: 11, color: "#ccc", textAlign: "center", marginTop: 16, paddingTop: 12, borderTop: "0.5px solid #f0f0f0" }}>
              본 분석은 AI가 생성한 정보로 투자 권유가 아닙니다. 투자 결정은 본인 판단과 책임 하에 이루어져야 합니다.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
