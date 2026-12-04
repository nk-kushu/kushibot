import type { IPolicy } from "../contracts/IPolicy.js";
import type { IResultContract } from "../contracts/validation/IResultContract.js";
import type { IClock } from "../contracts/runtime/IClock.js";
import type { IIdGenerator } from "../contracts/runtime/IIdGenerator.js";
import type { IExecutionContext } from "../executors/contracts/IExecutionContext.js";
import type { AgentTaskBindingRequest } from "../executors/AgentTaskBindingRequest.js";
import type { IAgentSessionBinding } from "./IAgentSessionBinding.js";
import type { IAgentRunStores } from "./IAgentRunStores.js";
import type { IModelGateway } from "../models/contracts/IModelGateway.js";
import type { ModelProfile } from "../models/ModelProfile.js";
import type { JsonValue } from "../contracts/persistence/JsonValue.js";
import { SessionAgentTaskFactory } from "../executors/SessionAgentTaskFactory.js";
import { BudgetedModelCall } from "../agentic/model/BudgetedModelCall.js";
import { ModelRequestValidator } from "../agentic/model/ModelRequestValidator.js";
import { AgentTaskSessionProvider } from "./AgentTaskSessionProvider.js";
import { AgentModelTurn } from "./AgentModelTurn.js";
import { DebugRecordingModelGateway } from "./DebugRecordingModelGateway.js";
import { ModelTokenTally, TallyingModelGateway } from "./ModelTokenTally.js";
import type { IScopedDebugRecorder } from "../events/debug/IScopedDebugRecorder.js";
import { NoopDebugRecorder } from "../events/debug/NoopDebugRecorder.js";

/** Output tokens per built-in agent turn when neither the runtime nor the model binding sets them. */
export const DEFAULT_TURN_OUTPUT_TOKENS = 4096;
/** Upper bound for `incompleteTurnRetries`. */
export const MAX_INCOMPLETE_TURN_RETRIES = 5;
/** Upper bound for an `observationRetention` entry, in later model turns. */
export const MAX_OBSERVATION_RETENTION_TURNS = 128;

/** Tool id → how many later model turns its observation stays in full before a short note replaces it. */
export type ObservationRetention = Readonly<Record<string, number>>;

/** Throws unless every entry names a tool and keeps it for 1..MAX_OBSERVATION_RETENTION_TURNS turns. */
export function validateObservationRetention(retention: ObservationRetention): ObservationRetention {
  if (typeof retention !== "object" || retention === null || Array.isArray(retention)) throw new Error("Invalid observationRetention.");
  for (const [toolId, turns] of Object.entries(retention))
    if (!toolId || !Number.isSafeInteger(turns) || turns < 1 || turns > MAX_OBSERVATION_RETENTION_TURNS)
      throw new Error(`Invalid observationRetention for ${toolId || "an empty tool id"}.`);
  return Object.freeze({ ...retention });
}
/** Upper bound for a configured `turnOutputTokens`; the model profile caps it further. */
export const MAX_TURN_OUTPUT_TOKENS = 1_000_000;

/** Replaces the run's model for one session; every model shares the run's budget. */
export type AgentModelBinding = Readonly<{
  gateway: IModelGateway;
  profile: ModelProfile;
  /** Overrides the runtime's `turnOutputTokens` for turns on this model, e.g. a reasoning model that thinks first. */
  turnOutputTokens?: number;
  /** Overrides the runtime's `incompleteTurnRetries` for turns on this model. */
  incompleteTurnRetries?: number;
}>;

/** Per-run dependencies shared by all executors and sessions in an agent invocation. */
export class AgentRunRuntime {
  /** Tokens of every model call this run makes, for `IAgentRunResult.modelTokens`. */
  readonly modelTokens = new ModelTokenTally();
  constructor(
    readonly context: IExecutionContext,
    readonly budgetScopeId: string,
    readonly stores: IAgentRunStores,
    readonly ids: IIdGenerator,
    readonly clock: IClock,
    readonly maxTurns: number,
    private readonly gateway: IModelGateway,
    private readonly profile: ModelProfile,
    private readonly modelTimeoutMs: number,
    /** This run's debug events; records nothing unless the host configured `debug`. */
    readonly debug: IScopedDebugRecorder = new NoopDebugRecorder(),
    /** Output tokens per built-in agent turn, before the profile's cap. */
    private readonly turnOutputTokens: number = DEFAULT_TURN_OUTPUT_TOKENS,
    /** Extra calls for an `incomplete` reply, before the profile-independent defaults of a binding. */
    private readonly incompleteTurnRetries: number = 0,
    /** Which tool observations are shortened after a while; none by default. */
    private readonly observationRetention: ObservationRetention = {},
  ) {}
  createTaskFactory<TResult>(
    result: IResultContract<TResult>,
    bindings: IPolicy<AgentTaskBindingRequest, IAgentSessionBinding<TResult>>,
    model?: AgentModelBinding,
  ): SessionAgentTaskFactory<TResult> {
    return new SessionAgentTaskFactory(
      new AgentTaskSessionProvider(this, bindings, model),
      result,
      this.ids,
      this.debug,
    );
  }
  createTurn(instructions: string, input: JsonValue, model?: AgentModelBinding): AgentModelTurn {
    const turnOutputTokens = model?.turnOutputTokens ?? this.turnOutputTokens;
    if (!Number.isSafeInteger(turnOutputTokens) || turnOutputTokens < 1 || turnOutputTokens > MAX_TURN_OUTPUT_TOKENS)
      throw new Error("Invalid turnOutputTokens.");
    const retries = model?.incompleteTurnRetries ?? this.incompleteTurnRetries;
    if (!Number.isSafeInteger(retries) || retries < 0 || retries > MAX_INCOMPLETE_TURN_RETRIES)
      throw new Error("Invalid incompleteTurnRetries.");
    return new AgentModelTurn(
      instructions,
      input,
      this.createModelCall(model),
      model?.profile ?? this.profile,
      this.modelTimeoutMs,
      this.debug,
      turnOutputTokens,
      retries,
      this.observationRetention,
    );
  }
  /** A model call charged to this run, for work outside a session such as scheduling. */
  createModelCall(model?: AgentModelBinding): BudgetedModelCall {
    return new BudgetedModelCall(
      new TallyingModelGateway(new DebugRecordingModelGateway(model?.gateway ?? this.gateway, this.debug), this.modelTokens),
      model?.profile ?? this.profile,
      this.stores.usage,
      this.budgetScopeId,
      this.clock,
      new ModelRequestValidator(),
    );
  }
  /** What `createModelCall` needs alongside it to size and bound a request. */
  modelLimits(model?: AgentModelBinding): Readonly<{ profile: ModelProfile; timeoutMs: number }> {
    return { profile: model?.profile ?? this.profile, timeoutMs: this.modelTimeoutMs };
  }
}
