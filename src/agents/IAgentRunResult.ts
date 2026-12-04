import type { JsonValue } from "../contracts/persistence/JsonValue.js";
import type { UsageLedgerSnapshot } from "../usage/UsageLedgerSnapshot.js";
import type { WorkflowRunSnapshot } from "../workflows/WorkflowRunSnapshot.js";
import type { ModelTokenUsage } from "./ModelTokenTally.js";
import type { WorkflowEngineOutcome } from "../workflows/WorkflowEngineOutcome.js";

export interface IAgentRunResult<TResult> {
  readonly runId: string;
  readonly result: TResult | null;
  readonly outcome: WorkflowEngineOutcome;
  readonly snapshot: WorkflowRunSnapshot;
  readonly usage: UsageLedgerSnapshot;
  /** Tokens this invocation's model calls used, with the cached and reasoning parts. */
  readonly modelTokens: ModelTokenUsage;
  readonly journal: readonly unknown[];
  readonly artifacts: Readonly<Record<string, JsonValue>>;
}
