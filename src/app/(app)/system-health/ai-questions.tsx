import { MessageSquareText } from "lucide-react";
import { Card, Collapsible, DetailList, EmptyState, Pill, SubText, Table, tableStyles, type Status } from "@/components/ui";
import { AI_MODELS } from "@/lib/settings/catalogue";
import { formatWhen } from "@/lib/format";
import type { AiOutcome, AiRun } from "@/server/deps";
import { KEEP_RUNS_DAYS, MAX_RUN_COST, MAX_SECONDS, MAX_STEPS } from "@/server/ai/pacing-ask";
import { SlackText } from "./slack-text";
import styles from "./health.module.css";

// Ticket #21: /pacing ask on System health (Admins only): today's AI spend against the cap,
// the model, the fail-safes, and the AI run records (A12): each question, the queries the AI
// ran with the data they returned, what it wrote and what was sent.

const OUTCOME: Record<AiOutcome, { label: string; status: Status }> = {
  answered: { label: "Answered", status: "on-track" },
  unverified: { label: "Figure didn't match: not sent", status: "over" },
  capped: { label: "Daily cap reached", status: "critical" },
  stopped: { label: "Stopped by a fail-safe", status: "over" },
  off: { label: "Switched off", status: "neutral" },
  failed: { label: "Failed", status: "critical" },
  running: { label: "Running", status: "neutral" },
};

const usd = (n: number) => `US$${n.toFixed(n > 0 && n < 0.1 ? 3 : 2)}`;

export function AiQuestions(props: { runs: AiRun[]; spent: number; cap: number; askOn: boolean; model: string; testMode: boolean }) {
  const model = AI_MODELS.find((m) => m.value === props.model)?.label ?? props.model;
  const share = props.cap > 0 ? Math.round((props.spent / props.cap) * 100) : 100;
  return (
    <Card
      title="AI questions (/pacing ask)"
      description={`Every question asked in Slack, what the AI looked up and what was sent. Kept ${KEEP_RUNS_DAYS} days.${props.testMode ? " Test mode: answered by the test stand-in model, nothing spent." : ""}`}
      actions={props.askOn ? <Pill status="on-track">On</Pill> : <Pill status="neutral">Switched off</Pill>}
      padded={false}
    >
      <div className={styles.aiSummary}>
        <DetailList
          items={[
            { label: "Spent today", value: `${usd(props.spent)} of the US$${props.cap.toFixed(2)} daily cap (${share}%). Warning in Slack at 80%; at the cap /pacing ask stops until tomorrow.` },
            { label: "Model", value: `${model}, through OpenRouter` },
            { label: "Fail-safes", value: `Each question: at most ${MAX_STEPS} AI calls, ${MAX_SECONDS} seconds and ${usd(MAX_RUN_COST)}; the same query three times stops it.` },
            { label: "Figure check", value: "Every figure in an answer is checked against the data the app gave the AI before it's sent." },
          ]}
        />
      </div>
      {props.runs.length === 0 ? (
        <EmptyState icon={<MessageSquareText size={22} />} title="No questions yet">
          {props.testMode ? "Try /pacing ask \"which of Shrishti's clients are overspending?\" in the Try a Slack command box below." : "Questions asked with /pacing ask in Slack show up here."}
        </EmptyState>
      ) : (
        <Table>
          <thead>
            <tr><th>When</th><th>Who</th><th>Question and answer</th><th>Outcome</th><th className={tableStyles.num}>AI calls</th><th className={tableStyles.num}>Cost</th></tr>
          </thead>
          <tbody>
            {props.runs.map((r) => (
              <tr key={r.id}>
                <td className={styles.nowrap}>{formatWhen(r.startedAt)}</td>
                <td>{r.userName}</td>
                <td className={styles.aiCell}>
                  <span className={styles.quote}>&ldquo;{r.question}&rdquo;</span>
                  {r.answer && <pre className={styles.slack}><SlackText text={r.answer} /></pre>}
                  {r.problems.length > 0 && <SubText>{r.problems.join(" · ")}</SubText>}
                  {(r.toolCalls.length > 0 || (r.draft && r.draft !== r.answer)) && (
                    <Collapsible flush title="What the AI looked up and wrote" count={r.toolCalls.length || undefined}>
                      <div className={styles.aiTrace}>
                        {r.toolCalls.map((t, i) => (
                          <div key={i}>
                            <SubText>
                              Query {i + 1}: {t.name} {JSON.stringify(t.args)}
                            </SubText>
                            <pre className={styles.aiData}>{JSON.stringify(t.result, null, 2)}</pre>
                          </div>
                        ))}
                        {r.draft && r.draft !== r.answer && (
                          <div>
                            <SubText>What the AI wrote{r.outcome === "unverified" ? " (not sent)" : ""}</SubText>
                            <pre className={styles.slack}><SlackText text={r.draft} /></pre>
                          </div>
                        )}
                      </div>
                    </Collapsible>
                  )}
                </td>
                <td><Pill status={OUTCOME[r.outcome].status}>{OUTCOME[r.outcome].label}</Pill></td>
                <td className={tableStyles.num}>{r.steps}</td>
                <td className={tableStyles.num}>{usd(r.cost)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
