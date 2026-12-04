import type { IClock } from "../contracts/runtime/IClock.js";
import type { IIdGenerator } from "../contracts/runtime/IIdGenerator.js";
import type { ExecutionScopeRef } from "../contracts/runtime/ExecutionScopeRef.js";
import type { IModelGateway } from "../models/contracts/IModelGateway.js";
import type { ModelProfile } from "../models/ModelProfile.js";
import type { UsageAmounts } from "../usage/UsageAmounts.js";
import type { IAgentRunStoreFactory } from "./IAgentRunStoreFactory.js";
import type { IScopedDebugRecorderFactory } from "../events/debug/IScopedDebugRecorderFactory.js";

export interface IAgentRuntimeOptions {
  readonly gateway: IModelGateway;
  readonly profile: ModelProfile;
  readonly stores?: IAgentRunStoreFactory;
  readonly clock?: IClock;
  readonly ids?: IIdGenerator;
  readonly scope?: ExecutionScopeRef;
  readonly maxTurns?: number;
  readonly timeoutMs?: number;
  readonly modelTimeoutMs?: number;
  /**
   * Output tokens each built-in agent turn may use, capped by the model profile's `maxOutputTokens`. Default 4096.
   * Reasoning models count their thinking against this, so raise it when a turn ends before the JSON action.
   */
  readonly turnOutputTokens?: number;
  /**
   * Extra model calls for a turn whose reply is `incomplete` (cut off at the output budget, e.g. a reasoning model that never
   * stopped thinking). Each retry is a new, budgeted call. Default 0: the turn stops.
   */
  readonly incompleteTurnRetries?: number;
  /**
   * Tool id → how many later model turns that tool's observation stays in the conversation in full. After that a short note
   * replaces it (the tool, its size, and that it can be called again), so a large read is not re-sent on every turn.
   * Tools not listed are kept for the whole session. Shortening changes the prompt, so the provider's prompt cache restarts
   * from that message.
   */
  readonly observationRetention?: Readonly<Record<string, number>>;
  readonly limits?: Partial<UsageAmounts>;
  /** Records debug events for each run: the run, workflow steps, model calls, tools and progress. */
  readonly debug?: IScopedDebugRecorderFactory;
}
