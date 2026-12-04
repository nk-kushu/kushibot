import type { IModelGateway } from "../models/contracts/IModelGateway.js";
import type { ModelRequest } from "../agentic/model/ModelRequest.js";
import type { ModelReply } from "../agentic/model/ModelReply.js";
import type { ModelCallControl } from "../agentic/model/ModelCallControl.js";

/** Tokens the model calls of one agent run used, summed over every reply that reported usage. */
export type ModelTokenUsage = Readonly<{
  /** Model calls that came back with usage, including incomplete and refused replies. */
  modelCalls: number;
  inputTokens: number;
  /** The part of `inputTokens` the provider read from its prompt cache. */
  cachedInputTokens: number;
  outputTokens: number;
  /** The part of `outputTokens` the model spent thinking. */
  reasoningTokens: number;
}>;

/** Sums token usage for one run; shared by every model call the run makes. */
export class ModelTokenTally {
  private usage = { modelCalls: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningTokens: 0 };
  record(reply: ModelReply): void {
    if (!reply.usage) return;
    this.usage.modelCalls += 1;
    this.usage.inputTokens += reply.usage.inputTokens;
    this.usage.cachedInputTokens += reply.usage.cachedInputTokens ?? 0;
    this.usage.outputTokens += reply.usage.outputTokens;
    this.usage.reasoningTokens += reply.usage.reasoningTokens ?? 0;
  }
  snapshot(): ModelTokenUsage {
    return Object.freeze({ ...this.usage });
  }
}

/** Counts the tokens of every reply that passes through it. */
export class TallyingModelGateway implements IModelGateway {
  constructor(private readonly gateway: IModelGateway, private readonly tally: ModelTokenTally) {}
  async generate(request: ModelRequest, control: ModelCallControl): Promise<ModelReply> {
    const reply = await this.gateway.generate(request, control);
    this.tally.record(reply);
    return reply;
  }
}
