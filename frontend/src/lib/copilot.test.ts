import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { mockApi } from "../test-utils";
import { CONNECTION_MESSAGE, api } from "./api";
import {
  CANCELLED,
  MOST_REQUESTS,
  PROBLEM_WORDS,
  SAVE_FAILED,
  TOO_MANY_STEPS,
  ask,
  change,
  lookUp,
  toolSpecs,
  type Card,
  type ChatMessage,
  type Line,
  type Problem,
  type ToolCall,
} from "./copilot";

type Thing = { id: number; name: string };

const TOOLS = [
  lookUp({
    name: "find_things",
    description: "Finds things",
    args: z.object({ search: z.string().optional() }),
    label: ({ search }) => `Looked up things matching "${search}"`,
    run: () => api<Thing[]>("/things"),
  }),
  change({
    name: "rename_thing",
    description: "Renames a thing",
    args: z.object({ id: z.int(), name: z.string() }),
    label: ({ id }) => `Prepared to rename thing ${id}`,
    prepare: async ({ id, name }) => {
      const thing = await api<Thing>(`/things/${id}`);
      if (thing.name === name) return { refused: `It's already called ${name}.` };
      return {
        card: {
          question: `Rename ${thing.name} to ${name}?`,
          details: ["Nothing else changes."],
          confirmLabel: "Rename",
        },
        save: async () => ({
          line: "Renamed.",
          result: await api<Thing>(`/things/${id}`, { method: "PATCH", body: { name } }),
        }),
      };
    },
  }),
];

function call(id: string, name: string, args: unknown): ToolCall {
  const text = typeof args === "string" ? args : JSON.stringify(args);
  return { id, type: "function", function: { name, arguments: text } };
}

const answer = (content: string) => ({ message: { content, tool_calls: null } });
const tools = (...calls: ToolCall[]) => ({ message: { content: null, tool_calls: calls } });
const find = (id: string) => call(id, "find_things", { search: "pump" });
const rename = (id: string, thing: number, name: string) => call(id, "rename_thing", { id: thing, name });

type Sent = { messages: ChatMessage[]; tools: { function: { parameters: Record<string, unknown> } }[] };

/** Stands in for the backend: a model that answers from a script, and the things the tools reach. */
function backend(script: unknown[], routes: Record<string, unknown> = {}) {
  const sent: Sent[] = [];
  const calls = mockApi({
    "POST /copilot": (body: unknown) => {
      sent.push(body as Sent);
      return { body: script[sent.length - 1] ?? answer("Out of script") };
    },
    "GET /things": [{ id: 1, name: "Pump" }],
    "GET /things/1": { id: 1, name: "Pump" },
    "GET /things/2": { id: 2, name: "Valve" },
    "PATCH /things/1": { id: 1, name: "Big pump" },
    "PATCH /things/2": { id: 2, name: "Big valve" },
    ...routes,
  });
  const saves = () => calls.filter((item) => item.method === "PATCH");
  const toolResults = (request: number) => sent[request].messages.filter((message) => message.role === "tool");
  return { sent, saves, toolResults };
}

async function run(question: string, decide: (card: Card) => boolean = () => true, history: ChatMessage[] = []) {
  const lines: Line[] = [];
  const cards: Card[] = [];
  const conversation = await ask({
    history,
    question,
    tools: TOOLS,
    show: (line) => lines.push(line),
    confirm: async (card) => {
      cards.push(card);
      return decide(card);
    },
  });
  return { lines, cards, conversation };
}

function resultOf(message: ChatMessage) {
  return message.role === "tool" ? JSON.parse(message.content) : undefined;
}

describe("ask", () => {
  it("takes a reply with text and no tools as the answer, after one request", async () => {
    const model = backend([answer("Two things.")]);
    const { lines, conversation } = await run("How many things?");
    expect(lines).toEqual([{ kind: "answer", text: "Two things." }]);
    expect(model.sent).toHaveLength(1);
    expect(model.sent[0].messages).toEqual([{ role: "user", content: "How many things?" }]);
    expect(conversation.at(-1)).toEqual({ role: "assistant", content: "Two things." });
  });

  it("carries on from the conversation so far", async () => {
    const model = backend([answer("Still two.")]);
    const history: ChatMessage[] = [
      { role: "user", content: "How many things?" },
      { role: "assistant", content: "Two things." },
    ];
    await run("And now?", undefined, history);
    expect(model.sent[0].messages).toEqual([...history, { role: "user", content: "And now?" }]);
  });

  it("runs a look-up, shows its line and sends the result back with the call's id", async () => {
    const model = backend([tools(find("call_1")), answer("There's a pump.")]);
    const { lines } = await run("Any pumps?");
    expect(lines).toEqual([
      { kind: "tool", text: 'Looked up things matching "pump"', change: false },
      { kind: "answer", text: "There's a pump." },
    ]);
    expect(model.sent[1].messages.at(-2)).toEqual({ role: "assistant", content: null, tool_calls: [find("call_1")] });
    expect(model.toolResults(1)).toEqual([
      { role: "tool", tool_call_id: "call_1", content: JSON.stringify([{ id: 1, name: "Pump" }]) },
    ]);
  });

  it("shows text that comes with tool calls as a line of its own", async () => {
    backend([{ message: { content: "Let me look.", tool_calls: [find("call_1")] } }, answer("Found it.")]);
    const { lines } = await run("Any pumps?");
    expect(lines.map((line) => line.kind)).toEqual(["answer", "tool", "answer"]);
    expect(lines[0]).toEqual({ kind: "answer", text: "Let me look." });
  });

  it("waits for a change to be confirmed, then saves it and says what changed", async () => {
    const model = backend([tools(rename("call_1", 1, "Big pump")), answer("Done.")]);
    let savedBeforeConfirm = -1;
    const { lines, cards } = await run("Rename the pump", () => {
      savedBeforeConfirm = model.saves().length;
      return true;
    });
    expect(cards).toEqual([
      { question: "Rename Pump to Big pump?", details: ["Nothing else changes."], confirmLabel: "Rename" },
    ]);
    expect(savedBeforeConfirm).toBe(0);
    expect(model.saves()).toEqual([{ method: "PATCH", path: "/things/1", body: { name: "Big pump" } }]);
    expect(lines).toEqual([
      { kind: "tool", text: "Prepared to rename thing 1", change: true },
      { kind: "outcome", text: "Renamed.", saved: true },
      { kind: "answer", text: "Done." },
    ]);
    expect(resultOf(model.toolResults(1)[0])).toEqual({ saved: { id: 1, name: "Big pump" } });
  });

  it("saves nothing on Cancel, tells the model, and skips the rest of that step", async () => {
    const step = tools(rename("call_1", 1, "Big pump"), rename("call_2", 2, "Big valve"), find("call_3"));
    const model = backend([step, answer("Nothing changed.")]);
    const { lines, cards } = await run("Rename both", () => false);
    expect(cards).toHaveLength(1);
    expect(model.saves()).toEqual([]);
    expect(lines).toContainEqual({ kind: "outcome", text: CANCELLED, saved: false });
    expect(lines.filter((line) => line.kind === "tool")).toHaveLength(1);
    const [first, second, third] = model.toolResults(1).map(resultOf);
    expect(first).toEqual({ cancelled: "The user cancelled this change, so nothing changed." });
    expect(second).toEqual({ skipped: "Not run, because the user cancelled an earlier change in this step." });
    expect(third).toEqual(second);
  });

  it("gives each change in a step its own card, one at a time", async () => {
    const model = backend([tools(rename("call_1", 1, "Big pump"), rename("call_2", 2, "Big valve")), answer("Done.")]);
    const { cards } = await run("Rename both");
    expect(cards.map((card) => card.question)).toEqual(["Rename Pump to Big pump?", "Rename Valve to Big valve?"]);
    expect(model.saves()).toHaveLength(2);
  });

  it("shows no card for a change that can't be made, and tells the model why", async () => {
    const model = backend([tools(rename("call_1", 1, "Pump")), answer("It already is.")]);
    const { cards } = await run("Call the pump Pump");
    expect(cards).toEqual([]);
    expect(resultOf(model.toolResults(1)[0])).toEqual({ error: "It's already called Pump." });
  });

  it("says so when a save fails, and tells the model", async () => {
    const model = backend([tools(rename("call_1", 1, "Big pump")), answer("That didn't work.")], {
      "PATCH /things/1": () => ({ status: 422, body: { detail: "Check the form.", fields: { name: "Too long" } } }),
    });
    const { lines } = await run("Rename the pump");
    expect(lines).toContainEqual({ kind: "outcome", text: SAVE_FAILED, saved: false });
    expect(resultOf(model.toolResults(1)[0])).toEqual({ error: "Check the form.", fields: { name: "Too long" } });
  });

  it.each([
    ["arguments that fail their schema", call("call_1", "rename_thing", { id: "one" }), "expected number"],
    ["arguments that aren't JSON", call("call_1", "rename_thing", "{id: 1"), "The arguments weren't valid JSON."],
    ["a tool that doesn't exist", call("call_1", "delete_thing", { id: 1 }), "There's no tool called delete_thing."],
  ])("doesn't run %s, and tells the model why", async (_name, bad, why) => {
    const model = backend([tools(bad), answer("Sorry.")]);
    const { lines, cards } = await run("Do it");
    expect(cards).toEqual([]);
    expect(lines).toEqual([{ kind: "answer", text: "Sorry." }]);
    expect(resultOf(model.toolResults(1)[0]).error).toContain(why);
  });

  it("takes no arguments at all as none, for a tool that needs none", async () => {
    const model = backend([tools(call("call_1", "find_things", "")), answer("A pump.")]);
    await run("What is there?");
    expect(resultOf(model.toolResults(1)[0])).toEqual([{ id: 1, name: "Pump" }]);
  });

  it("sends an error from Accountable back to the model as the tool's result", async () => {
    const model = backend([tools(rename("call_1", 9, "Big pump")), answer("There's no thing 9.")]);
    const { lines } = await run("Rename thing 9");
    expect(resultOf(model.toolResults(1)[0])).toEqual({ error: "No route in the test", fields: {} });
    expect(lines.at(-1)).toEqual({ kind: "answer", text: "There's no thing 9." });
  });

  it("ends the question with the connection words when Accountable can't be reached", async () => {
    const model = backend([tools(find("call_1")), answer("Never sent.")]);
    const reachable = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url === "/api/things" ? Promise.reject(new TypeError("Failed to fetch")) : reachable(url, init),
    );
    const { lines, conversation } = await run("Any pumps?");
    expect(lines).toEqual([{ kind: "problem", text: CONNECTION_MESSAGE }]);
    expect(model.sent).toHaveLength(1);
    expect(conversation).toEqual([{ role: "user", content: "Any pumps?" }]);
  });

  it("stops after the 8th request without an answer, and sends no 9th", async () => {
    const model = backend(Array.from({ length: 12 }, (_, index) => tools(find(`call_${index}`))));
    const { lines, conversation } = await run("Go round in circles");
    expect(model.sent).toHaveLength(MOST_REQUESTS);
    expect(lines.at(-1)).toEqual({ kind: "problem", text: TOO_MANY_STEPS });
    expect(lines.filter((line) => line.kind === "tool")).toHaveLength(MOST_REQUESTS - 1);
    // The 8th step's calls never ran, so they stay out of the conversation, which can carry on.
    expect(conversation.at(-1)).toMatchObject({ role: "tool", tool_call_id: "call_6" });
  });

  it.each(Object.entries(PROBLEM_WORDS))("shows the words for %s", async (problem, words) => {
    backend([{ problem: problem as Problem }]);
    const { lines, conversation } = await run("Hello");
    expect(lines).toEqual([{ kind: "problem", text: words }]);
    expect(conversation).toEqual([{ role: "user", content: "Hello" }]);
  });

  it("shows the failed words when the backend itself fails", async () => {
    backend([], { "POST /copilot": () => ({ status: 500, body: { detail: "Something went wrong." } }) });
    const { lines } = await run("Hello");
    expect(lines).toEqual([{ kind: "problem", text: PROBLEM_WORDS.failed }]);
  });

  it("sends the tools as JSON Schema, with no $schema key", async () => {
    const model = backend([answer("Hi.")]);
    await run("Hello");
    expect(model.sent[0].tools).toEqual(toolSpecs(TOOLS));
    const [findSpec] = toolSpecs(TOOLS);
    expect(findSpec).toEqual({
      type: "function",
      function: {
        name: "find_things",
        description: "Finds things",
        parameters: { type: "object", properties: { search: { type: "string" } }, additionalProperties: false },
      },
    });
  });
});
