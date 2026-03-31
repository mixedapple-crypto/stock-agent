import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { fetchFinnhubData } from "@/lib/finnhub";
import { extractTicker } from "@/lib/ticker";
import {
  PARALLEL_AGENTS,
  AGENT_META,
  COORDINATOR_SYSTEM,
  SYNTHESIZER_SYSTEM,
  VERDICT_TOOL,
  buildCoordinatorPrompt,
  buildAgentPrompt,
  buildSummaryPrompt,
} from "@/lib/agents";
import { FinnhubData, SSEEvent, Verdict } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { query } = await req.json() as { query: string };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: SSEEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      try {
        const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

        // ── 1. Ticker extraction + Finnhub data ──────────────────────────────
        let finnhubData: FinnhubData | null = null;
        const ticker = await extractTicker(query);
        if (ticker) {
          try {
            finnhubData = await fetchFinnhubData(ticker);
            send({ type: "finnhub_done", data: finnhubData });
          } catch {
            // non-fatal: continue without market data
          }
        }

        // ── 2. Coordinator ────────────────────────────────────────────────────
        let guideline = "";
        try {
          const coordRes = await anthropic.messages.create({
            model: "claude-sonnet-4-5",
            max_tokens: 300,
            temperature: 0.2,
            system: COORDINATOR_SYSTEM,
            messages: [{ role: "user", content: buildCoordinatorPrompt(query, finnhubData) }],
          });
          guideline = coordRes.content[0].type === "text" ? coordRes.content[0].text : "";
          send({ type: "coordinator_done", guideline });
        } catch {
          // non-fatal: proceed without guideline
        }

        // ── 3. 5 agents — Promise.allSettled ─────────────────────────────────
        const results: Record<string, string> = {};

        const settled = await Promise.allSettled(
          PARALLEL_AGENTS.map(async (agentId) => {
            send({ type: "agent_start", agentId });
            const agentRes = await anthropic.messages.create({
              model: "claude-sonnet-4-5",
              max_tokens: 1000,
              temperature: 0.2,
              system: AGENT_META[agentId].systemPrompt,
              messages: [{ role: "user", content: buildAgentPrompt(agentId, query, finnhubData, guideline) }],
            });
            const output = agentRes.content[0].type === "text" ? agentRes.content[0].text : "";
            results[agentId] = output;
            send({ type: "agent_done", agentId, output });
            return output;
          })
        );

        // 실패 에이전트 알림
        settled.forEach((r, i) => {
          if (r.status === "rejected") {
            send({ type: "agent_error", agentId: PARALLEL_AGENTS[i] });
          }
        });

        // 과반 실패 시 파이프라인 중단
        const failedCount = settled.filter(r => r.status === "rejected").length;
        if (failedCount >= 3) {
          send({ type: "pipeline_error", message: `에이전트 ${failedCount}개가 응답하지 않아 분석을 완료할 수 없습니다.` });
          controller.close();
          return;
        }

        // ── 4. Synthesizer — Tool Use + 1 retry ──────────────────────────────
        let verdict: Verdict | null = null;
        let lastErr = "";
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const summaryRes = await anthropic.messages.create({
              model: "claude-sonnet-4-5",
              max_tokens: 1024,
              temperature: 0.2,
              tools: [VERDICT_TOOL],
              tool_choice: { type: "tool", name: "submit_verdict" },
              system: SYNTHESIZER_SYSTEM,
              messages: [{ role: "user", content: buildSummaryPrompt(query, results, finnhubData) }],
            });

            const toolUse = summaryRes.content.find(b => b.type === "tool_use");
            if (!toolUse || toolUse.type !== "tool_use") throw new Error("tool_use block not found");
            verdict = toolUse.input as Verdict;
            break;
          } catch (e) {
            lastErr = e instanceof Error ? e.message : String(e);
            if (attempt === 2) console.error("Synthesizer failed:", lastErr);
          }
        }

        if (verdict) {
          send({ type: "summary_done", verdict });
        } else {
          send({ type: "pipeline_error", message: `종합 분석 생성 실패: ${lastErr}` });
        }

        controller.close();
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Unknown error";
        const encoder2 = new TextEncoder();
        controller.enqueue(encoder2.encode(`data: ${JSON.stringify({ type: "pipeline_error", message: msg })}\n\n`));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}
