import { z } from "zod";

import { ApiError, CONNECTION_MESSAGE, api } from "./api";

/** One question takes at most this many requests to the model, so a model going round in circles stops (CP11). */
export const MOST_REQUESTS = 8;

export const PROBLEM_WORDS = {
  no_key: "Copilot needs an OpenRouter key. Add OPENROUTER_API_KEY to the .env file, then restart Accountable.",
  bad_key: "OpenRouter didn't accept the key. Check OPENROUTER_API_KEY in the .env file, then restart Accountable.",
  limit:
    "The free models' limit has been reached. Wait a minute and try again. If it still fails, today's limit is used up.",
  no_credit: "The OpenRouter account doesn't have enough credit for this model.",
  unreachable: "Can't reach OpenRouter. Check the internet connection and try again.",
  failed:
    "The model couldn't answer this time. Try again. If it keeps failing, check OPENROUTER_MODEL in the .env file.",
};
export const TOO_MANY_STEPS =
  "That needed more steps than Copilot takes for one question. Try asking for less at once.";
export const CANCELLED = "Cancelled, so nothing changed.";
export const SAVE_FAILED = "Couldn't save this, so nothing changed.";

export type Problem = keyof typeof PROBLEM_WORDS;

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

export type ChatMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

type Reply = { message: { content: string | null; tool_calls: ToolCall[] | null } } | { problem: Problem };

/** What a change will do, in words from the API, shown for the user to confirm. */
export type Card = { question: string; details: string[]; confirmLabel: string };

/** A change that's ready to save, or the reason it can't be made, which goes back to the model. */
export type Prepared = { card: Card; save: () => Promise<{ line: string; result: unknown }> } | { refused: string };

type Described<S extends z.ZodType> = {
  name: string;
  description: string;
  args: S;
  /** The line shown once it has run, made from what it was given. */
  label(args: z.output<S>): string;
};

export type LookUp<S extends z.ZodType = z.ZodType> = Described<S> & {
  kind: "look-up";
  run(args: z.output<S>): Promise<unknown>;
};

/** Reads what its card needs, then saves only once the user confirms. */
export type Change<S extends z.ZodType = z.ZodType> = Described<S> & {
  kind: "change";
  prepare(args: z.output<S>): Promise<Prepared>;
};

export type Tool = LookUp | Change;

export function lookUp<S extends z.ZodType>(tool: Omit<LookUp<S>, "kind">): Tool {
  return { kind: "look-up", ...tool };
}

export function change<S extends z.ZodType>(tool: Omit<Change<S>, "kind">): Tool {
  return { kind: "change", ...tool };
}

/** What the conversation shows, apart from the user's questions and the cards. */
export type Line =
  | { kind: "answer"; text: string }
  | { kind: "tool"; text: string; change: boolean }
  | { kind: "outcome"; text: string; saved: boolean }
  | { kind: "problem"; text: string };

type Asking = {
  history: ChatMessage[];
  question: string;
  tools: Tool[];
  show: (line: Line) => void;
  confirm: (card: Card) => Promise<boolean>;
};

type Outcome = { result: unknown; cancelled?: boolean };

/** The tools as the model is sent them: names, descriptions and arguments as JSON Schema. */
export function toolSpecs(tools: Tool[]) {
  return tools.map((tool) => {
    const parameters = z.toJSONSchema(tool.args);
    delete parameters.$schema;
    return { type: "function", function: { name: tool.name, description: tool.description, parameters } };
  });
}

function readArguments(tool: Tool, text: string): { args?: unknown; error?: string } {
  let parsed: unknown;
  try {
    // Some models send nothing at all for a tool with no arguments.
    parsed = JSON.parse(text || "{}");
  } catch {
    return { error: "The arguments weren't valid JSON." };
  }
  const checked = tool.args.safeParse(parsed);
  return checked.success ? { args: checked.data } : { error: z.prettifyError(checked.error) };
}

async function makeChange(tool: Change, args: unknown, { show, confirm }: Asking): Promise<Outcome> {
  const prepared = await tool.prepare(args);
  show({ kind: "tool", text: tool.label(args), change: true });
  if ("refused" in prepared) return { result: { error: prepared.refused } };

  if (!(await confirm(prepared.card))) {
    show({ kind: "outcome", text: CANCELLED, saved: false });
    return { result: { cancelled: "The user cancelled this change, so nothing changed." }, cancelled: true };
  }
  try {
    const saved = await prepared.save();
    show({ kind: "outcome", text: saved.line, saved: true });
    return { result: { saved: saved.result } };
  } catch (error) {
    show({ kind: "outcome", text: SAVE_FAILED, saved: false });
    throw error;
  }
}

/** An error from Accountable goes back to the model, unless Accountable can't be reached at all. */
async function runCall(call: ToolCall, asking: Asking): Promise<Outcome> {
  const tool = asking.tools.find((item) => item.name === call.function.name);
  if (!tool) return { result: { error: `There's no tool called ${call.function.name}.` } };
  const { args, error } = readArguments(tool, call.function.arguments);
  if (error !== undefined) return { result: { error } };

  try {
    if (tool.kind === "change") return await makeChange(tool, args, asking);
    const result = await tool.run(args);
    asking.show({ kind: "tool", text: tool.label(args), change: false });
    return { result };
  } catch (failure) {
    if (!(failure instanceof ApiError) || failure.kind === "connection") throw failure;
    return { result: { error: failure.message, fields: failure.fields } };
  }
}

/** Runs one step's tool calls in order. Cancel skips every call after it in the step (CP13). */
async function runStep(calls: ToolCall[], asking: Asking): Promise<ChatMessage[]> {
  const results: ChatMessage[] = [];
  let cancelled = false;
  for (const call of calls) {
    const outcome: Outcome = cancelled
      ? { result: { skipped: "Not run, because the user cancelled an earlier change in this step." } }
      : await runCall(call, asking);
    cancelled ||= outcome.cancelled === true;
    results.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(outcome.result) });
  }
  return results;
}

/**
 * Works one question through to its answer, a problem or the request limit, showing each line as it goes.
 * Returns the conversation to carry on from, which only ever holds whole steps.
 */
export async function ask(asking: Asking): Promise<ChatMessage[]> {
  const { history, question, tools, show } = asking;
  const messages: ChatMessage[] = [...history, { role: "user", content: question }];
  const specs = toolSpecs(tools);
  try {
    for (let request = 1; request <= MOST_REQUESTS; request++) {
      const reply = await api<Reply>("/copilot", { method: "POST", body: { messages, tools: specs } });
      if ("problem" in reply) {
        show({ kind: "problem", text: PROBLEM_WORDS[reply.problem] });
        return messages;
      }
      const { content, tool_calls: calls } = reply.message;
      if (!calls?.length) {
        show({ kind: "answer", text: content ?? "" });
        return [...messages, { role: "assistant", content }];
      }
      if (request === MOST_REQUESTS) break;
      if (content) show({ kind: "answer", text: content });
      const results = await runStep(calls, asking);
      messages.push({ role: "assistant", content, tool_calls: calls }, ...results);
    }
    show({ kind: "problem", text: TOO_MANY_STEPS });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    show({ kind: "problem", text: error.kind === "connection" ? CONNECTION_MESSAGE : PROBLEM_WORDS.failed });
  }
  return messages;
}
