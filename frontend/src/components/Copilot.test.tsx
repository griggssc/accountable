import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { api } from "../lib/api";
import { CANCELLED, PROBLEM_WORDS, change, lookUp, type ToolCall } from "../lib/copilot";
import { mockApi, renderApp, user } from "../test-utils";
import { Copilot } from "./Copilot";

const TOOLS = [
  lookUp({
    name: "find_things",
    description: "Finds things",
    args: z.object({}),
    label: () => "Looked up things",
    run: () => api("/things"),
  }),
  change({
    name: "rename_thing",
    description: "Renames a thing",
    args: z.object({ name: z.string() }),
    label: () => "Prepared to rename a thing",
    prepare: async ({ name }) => ({
      card: { question: `Rename Pump to ${name}?`, details: ["Nothing else changes."], confirmLabel: "Rename" },
      save: async () => ({ line: "Renamed.", result: await api("/things/1", { method: "PATCH", body: { name } }) }),
    }),
  }),
];

const answer = (content: string) => ({ message: { content, tool_calls: null } });
const call = (name: string, args: object): ToolCall => ({
  id: `call_${name}`,
  type: "function",
  function: { name, arguments: JSON.stringify(args) },
});
const tools = (...calls: ToolCall[]) => ({ message: { content: null, tool_calls: calls } });

/** A scripted model, and the things the tools reach. */
function model(script: unknown[]) {
  let step = 0;
  return mockApi({
    "POST /copilot": () => ({ body: script[step++] ?? answer("Out of script") }),
    "GET /things": [{ id: 1, name: "Pump" }],
    "PATCH /things/1": { id: 1, name: "Big pump" },
  });
}

/** Holds the model's replies back until a test lets them go. Call it after model(), which it wraps. */
function holdTheModel() {
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  const reply = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/copilot") await held;
    return reply(url, init);
  });
  return () => letGo();
}

function openPanel(onClose = () => {}) {
  const view = renderApp(<Copilot open tools={TOOLS} onClose={onClose} />);
  const panel = within(screen.getByRole("dialog", { name: "Copilot" }));
  const conversation = within(panel.getByRole("log", { name: "Conversation" }));
  return { ...view, panel, conversation, box: panel.getByRole("textbox", { name: "Ask a question" }) };
}

const saves = (calls: { method: string }[]) => calls.filter((item) => item.method === "PATCH");

describe("the Copilot panel", () => {
  it("says where questions go, and what it can do before the first question", () => {
    const { panel, conversation } = openPanel();
    expect(panel.getByRole("heading", { name: "Copilot" })).toBeTruthy();
    expect(
      panel.getByText("Your questions, and the records Copilot reads to answer them, go to OpenRouter."),
    ).toBeTruthy();
    expect(conversation.getByText(/^Ask about your deals, contacts and follow-ups/)).toBeTruthy();
  });

  it("is a live region, so a screen reader reads each new line", () => {
    const { panel } = openPanel();
    // A log is a polite live region by definition.
    expect(panel.getByRole("log", { name: "Conversation" }).getAttribute("role")).toBe("log");
  });

  it("puts focus in the box when it opens", () => {
    const { box } = openPanel();
    expect(document.activeElement).toBe(box);
  });

  it("sends on Enter, and starts a new line on Shift+Enter", async () => {
    const calls = model([answer("Hello.")]);
    const { box, conversation } = openPanel();
    await user().type(box, "First line{Shift>}{Enter}{/Shift}second line");
    expect((box as HTMLTextAreaElement).value).toBe("First line\nsecond line");
    expect(calls).toEqual([]);

    await user().keyboard("{Enter}");
    expect(await conversation.findByText("Hello.")).toBeTruthy();
    expect(conversation.getByText("First line second line", { normalizer: (text) => text.replace(/\s+/g, " ") }));
    expect((box as HTMLTextAreaElement).value).toBe("");
  });

  it("sends nothing more while it works", async () => {
    const calls = model([answer("Hello."), answer("Again.")]);
    const letGo = holdTheModel();
    const { box, panel, conversation } = openPanel();
    await user().type(box, "Hi{Enter}");
    expect(await conversation.findByText("Working on it")).toBeTruthy();

    await user().type(box, "Another{Enter}");
    expect(panel.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(true);
    letGo();
    expect(await conversation.findByText("Hello.")).toBeTruthy();
    expect(conversation.queryByText("Working on it")).toBeNull();
    expect(calls.filter((item) => item.path === "/copilot")).toHaveLength(1);
  });

  it("shows tool lines, then the answer", async () => {
    model([tools(call("find_things", {})), answer("One pump.")]);
    const { box, conversation } = openPanel();
    await user().type(box, "What is there?{Enter}");
    expect(await conversation.findByText("One pump.")).toBeTruthy();
    const lines = conversation.getAllByText(/./).map((line) => line.textContent);
    expect(lines.slice(-3)).toEqual(["What is there?", "Looked up things", "One pump."]);
  });

  it("shows an answer's Markdown, HTML, links and images as plain text, loading nothing", async () => {
    const written =
      "**Bold** <b>bold</b> [a link](https://evil.example) ![image](https://evil.example/x.png) <img src=x>";
    model([answer(written)]);
    const { box, panel, conversation } = openPanel();
    await user().type(box, "Hi{Enter}");
    expect(await conversation.findByText(written)).toBeTruthy();
    expect(panel.getByRole("log").querySelector("a, img, b")).toBeNull();
  });

  it("puts focus on a card, where Enter saves nothing", async () => {
    const calls = model([tools(call("rename_thing", { name: "Big pump" })), answer("Done.")]);
    const { box, panel } = openPanel();
    await user().type(box, "Rename it{Enter}");
    const card = await panel.findByRole("group", { name: "Rename Pump to Big pump?" });
    expect(document.activeElement).toBe(card);
    expect(within(card).getByText("Nothing else changes.")).toBeTruthy();

    await user().keyboard("{Enter}");
    expect(saves(calls)).toEqual([]);
    expect(within(card).getByRole("button", { name: "Rename" })).toBeTruthy();
    expect(panel.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(true);
    expect(panel.queryByText("Working on it")).toBeNull();
  });

  it("saves once confirmed, says what changed, and refreshes every screen", async () => {
    const calls = model([tools(call("rename_thing", { name: "Big pump" })), answer("Done.")]);
    const { box, panel, client } = openPanel();
    const refresh = vi.spyOn(client, "invalidateQueries");
    await user().type(box, "Rename it{Enter}");
    const card = await panel.findByRole("group", { name: "Rename Pump to Big pump?" });

    await user().click(within(card).getByRole("button", { name: "Rename" }));
    expect(await within(card).findByText("Renamed.")).toBeTruthy();
    expect(within(card).queryByRole("button")).toBeNull();
    expect(saves(calls)).toHaveLength(1);
    expect(refresh).toHaveBeenCalledWith();
    expect(await panel.findByText("Done.")).toBeTruthy();
  });

  it("saves nothing on Cancel, and says so on the card", async () => {
    const calls = model([tools(call("rename_thing", { name: "Big pump" })), answer("Left it.")]);
    const { box, panel, client } = openPanel();
    const refresh = vi.spyOn(client, "invalidateQueries");
    await user().type(box, "Rename it{Enter}");
    const card = await panel.findByRole("group", { name: "Rename Pump to Big pump?" });

    await user().click(within(card).getByRole("button", { name: "Cancel" }));
    expect(await within(card).findByText(CANCELLED)).toBeTruthy();
    expect(saves(calls)).toEqual([]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each(Object.entries(PROBLEM_WORDS))("shows the words for %s, and keeps the question", async (problem, words) => {
    model([{ problem }]);
    const { box, conversation } = openPanel();
    await user().type(box, "Hi{Enter}");
    expect(await conversation.findByText(words)).toBeTruthy();
    expect(conversation.getByText("Hi")).toBeTruthy();
  });

  it("starts a new conversation, forgetting the old one", async () => {
    const calls = model([answer("Hello."), answer("Fresh.")]);
    const { box, panel, conversation } = openPanel();
    await user().type(box, "Hi{Enter}");
    await conversation.findByText("Hello.");

    await user().click(panel.getByRole("button", { name: "New conversation" }));
    expect(conversation.queryByText("Hello.")).toBeNull();
    expect(conversation.getByText(/^Ask about your deals/)).toBeTruthy();
    expect(document.activeElement).toBe(box);

    await user().type(box, "Again{Enter}");
    await conversation.findByText("Fresh.");
    const sent = calls.filter((item) => item.path === "/copilot").at(-1)!.body as { messages: unknown[] };
    expect(sent.messages).toEqual([{ role: "user", content: "Again" }]);
  });

  it("closes with its Close button and with Escape", async () => {
    const onClose = vi.fn();
    const { panel } = openPanel(onClose);
    await user().click(panel.getByRole("button", { name: "Close Copilot" }));
    await user().keyboard("{Escape}");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
  });
});
