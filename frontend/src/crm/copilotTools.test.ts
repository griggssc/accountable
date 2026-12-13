import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../lib/api";
import { toolSpecs, type Change, type LookUp, type Prepared } from "../lib/copilot";
import { META, mockApi } from "../test-utils";
import { MOST_ROWS, crmTools } from "./copilotTools";
import type { ContactRow, Deal, FollowUp, OrganizationRow, Stage } from "./queries";

const NOW = new Date(2026, 11, 12, 15, 30);

function deal(id: number, name: string, stage: Stage, close_date: string, extra: Partial<Deal> = {}): Deal {
  return {
    id,
    name,
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 5,
    main_contact_name: "Sam Carter",
    stage,
    value: 10000,
    probability: 70,
    expected_revenue: 7000,
    close_date,
    position: 0,
    ...extra,
  };
}

const DEALS = [
  deal(1, "Acme renewal", "negotiation", "2026-12-20", { organization_name: "Acme" }),
  deal(2, "Pump upgrade", "proposal", "2026-12-01"),
  deal(3, "Valve order", "won", "2026-12-05"),
  deal(4, "Old pumps", "qualified", "2026-11-30"),
  deal(5, "Spring service", "new", "2027-01-15", { main_contact_name: "Ana Lima" }),
  deal(6, "Lost filter", "lost", "2026-12-10"),
];

function contact(id: number, name: string, status: ContactRow["status"], extra: Partial<ContactRow> = {}): ContactRow {
  const base = { email: null, phone: null, job_title: null, organization_id: 1, organization_name: "Acme" };
  return { id, name, status, last_activity: null, ...base, ...extra };
}

const CONTACTS = [
  contact(5, "Sam Carter", "qualified", { email: "sam@acme.example" }),
  contact(6, "Ana Lima", "customer", { job_title: "Buyer" }),
  contact(7, "Bo Chen", "lead", { organization_name: "Harbor & Pine" }),
];

const ORGANIZATIONS = [
  { id: 2, name: "Harbor & Pine", industry: "Shipping", website: null },
  { id: 1, name: "Acme", industry: "Manufacturing", website: "https://acme.example" },
] as OrganizationRow[];

const FOLLOW_UP: FollowUp = {
  id: 31,
  description: "Send revised quote",
  follow_up_date: "2026-12-03",
  overdue: true,
  about: { kind: "deal", id: 1, name: "Acme renewal" },
};

function tool(name: string) {
  const found = crmTools.find((item) => item.name === name);
  if (!found) throw new Error(`No tool called ${name}`);
  return found;
}

function lookUp(name: string, args: unknown) {
  const found = tool(name) as LookUp;
  return found.run(found.args.parse(args)) as Promise<{ found: number; rows: { id: number }[] }>;
}

function prepare(name: string, args: unknown): Promise<Prepared> {
  const found = tool(name) as Change;
  return found.prepare(found.args.parse(args));
}

async function card(name: string, args: unknown) {
  const prepared = await prepare(name, args);
  if (!("card" in prepared)) throw new Error(`Refused: ${prepared.refused}`);
  return prepared;
}

function line(name: string, args: unknown) {
  const found = tool(name);
  return found.label(found.args.parse(args));
}

const ids = (result: { rows: { id: number }[] }) => result.rows.map((row) => row.id);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  mockApi({
    "GET /deals": DEALS,
    "GET /contacts": CONTACTS,
    "GET /organizations": ORGANIZATIONS,
    "GET /meta": META,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("find_deals", () => {
  it("finds the deals closing this month, earliest first", async () => {
    const result = await lookUp("find_deals", { close_from: "2026-12-01", close_to: "2026-12-31" });
    expect(ids(result)).toEqual([2, 3, 6, 1]);
    expect(result.found).toBe(4);
  });

  it("finds by close date from or to alone", async () => {
    expect(ids(await lookUp("find_deals", { close_from: "2026-12-20" }))).toEqual([1, 5]);
    expect(ids(await lookUp("find_deals", { close_to: "2026-12-01" }))).toEqual([4, 2]);
  });

  it("finds by stage", async () => {
    expect(ids(await lookUp("find_deals", { stage: "won" }))).toEqual([3]);
  });

  it("finds open or closed deals", async () => {
    expect(ids(await lookUp("find_deals", { state: "open" }))).toEqual([4, 2, 1, 5]);
    expect(ids(await lookUp("find_deals", { state: "closed" }))).toEqual([3, 6]);
  });

  it("finds late deals: open, with a close date before today", async () => {
    expect(ids(await lookUp("find_deals", { late: true }))).toEqual([4, 2]);
  });

  it("searches any text field, ignoring case", async () => {
    expect(ids(await lookUp("find_deals", { search: "PUMP" }))).toEqual([4, 2]);
    expect(ids(await lookUp("find_deals", { search: "acme" }))).toEqual([1]);
    expect(ids(await lookUp("find_deals", { search: "ana lima" }))).toEqual([5]);
    expect(ids(await lookUp("find_deals", { search: "negotiation" }))).toEqual([1]);
  });

  it("refuses a date that isn't YYYY-MM-DD", () => {
    expect(tool("find_deals").args.safeParse({ close_from: "December 1" }).success).toBe(false);
  });

  it.each(["2026-02-30", "2026-13-01", "2026-04-31", "2027-02-29"])("refuses %s, which isn't a real date", (date) => {
    expect(tool("find_deals").args.safeParse({ close_to: date }).success).toBe(false);
  });

  it("takes Feb 29 in a leap year", () => {
    expect(tool("find_deals").args.safeParse({ close_to: "2028-02-29" }).success).toBe(true);
  });
});

describe("lists", () => {
  it(`stop at ${MOST_ROWS} rows and give the number found`, async () => {
    const many = Array.from({ length: 63 }, (_, index) => deal(index + 1, `Deal ${index}`, "new", "2026-12-20"));
    mockApi({ "GET /deals": many });
    const result = await lookUp("find_deals", {});
    expect(result.found).toBe(63);
    expect(result.rows).toHaveLength(MOST_ROWS);
  });

  it("find contacts by status, by name", async () => {
    expect(ids(await lookUp("find_contacts", { status: "customer" }))).toEqual([6]);
    expect(ids(await lookUp("find_contacts", {}))).toEqual([6, 7, 5]);
  });

  it("search contacts' text fields, ignoring case", async () => {
    expect(ids(await lookUp("find_contacts", { search: "BUYER" }))).toEqual([6]);
    expect(ids(await lookUp("find_contacts", { search: "sam@" }))).toEqual([5]);
    expect(ids(await lookUp("find_contacts", { search: "harbor", status: "lead" }))).toEqual([7]);
  });

  it("search organizations' text fields, by name", async () => {
    expect(ids(await lookUp("find_organizations", {}))).toEqual([1, 2]);
    expect(ids(await lookUp("find_organizations", { search: "shipping" }))).toEqual([2]);
  });
});

describe("look-ups of one record", () => {
  it("ask for the newest 50 entries of a timeline", async () => {
    const calls = mockApi({ "GET /deals/4/timeline?limit=50&offset=0": { entries: [], total: 0 } });
    await lookUp("get_timeline", { record: "deal", id: 4 });
    await lookUp("get_timeline", { record: "organization", id: 2 }).catch(() => undefined);
    expect(calls.map((call) => call.path)).toEqual([
      "/deals/4/timeline?limit=50&offset=0",
      "/organizations/2/timeline?limit=50&offset=0",
    ]);
  });

  it.each([
    ["get_organization", "/organizations/3"],
    ["get_contact", "/contacts/3"],
    ["get_deal", "/deals/3"],
  ])("%s reads %s", async (name, path) => {
    const calls = mockApi({ [`GET ${path}`]: { id: 3 } });
    expect(await lookUp(name, { id: 3 })).toEqual({ id: 3 });
    expect(calls[0].path).toBe(path);
  });

  it("reads the dashboard", async () => {
    mockApi({ "GET /dashboard": { today: "2026-12-12" } });
    expect(await lookUp("get_dashboard", {})).toEqual({ today: "2026-12-12" });
  });
});

describe("lines", () => {
  it.each([
    ["get_dashboard", {}, "Looked at the dashboard"],
    [
      "find_deals",
      { close_from: "2026-12-01", close_to: "2026-12-31" },
      "Looked up deals closing Dec 1 to Dec 31, 2026",
    ],
    [
      "find_deals",
      { close_from: "2026-12-01", close_to: "2027-01-31" },
      "Looked up deals closing Dec 1, 2026 to Jan 31, 2027",
    ],
    ["find_deals", { close_from: "2026-12-01" }, "Looked up deals closing from Dec 1, 2026"],
    ["find_deals", { close_to: "2026-12-31" }, "Looked up deals closing by Dec 31, 2026"],
    ["find_deals", { search: "Acme" }, 'Looked up deals matching "Acme"'],
    ["find_deals", { late: true, stage: "proposal" }, "Looked up late deals at Proposal"],
    ["find_deals", { state: "open" }, "Looked up open deals"],
    ["find_contacts", { status: "lead", search: "acme" }, 'Looked up leads matching "acme"'],
    ["find_contacts", { status: "qualified" }, "Looked up qualified contacts"],
    ["find_contacts", {}, "Looked up contacts"],
    ["find_organizations", { search: "pine" }, 'Looked up organizations matching "pine"'],
    ["get_organization", { id: 2 }, "Looked up organization 2"],
    ["get_timeline", { record: "contact", id: 5 }, "Looked up the timeline of contact 5"],
    ["move_deal", { deal_id: 1, stage: "won" }, "Prepared to move deal 1 to Won"],
    ["log_activity", { deal_id: 1, type: "email", description: "Sent" }, "Prepared to log an email on deal 1"],
    ["log_activity", { contact_id: 5, type: "call", description: "Rang" }, "Prepared to log a call on contact 5"],
    ["mark_follow_up_done", { activity_id: 31 }, "Prepared to mark follow-up 31 done"],
  ])("%s with %j reads %s", (name, args, expected) => {
    expect(line(name, args)).toBe(expected);
  });
});

describe("move_deal", () => {
  function deals(stage: Stage, main_contact_id: number | null = 5) {
    return { "GET /deals/1": deal(1, "Acme renewal", stage, "2026-12-20", { main_contact_id }) };
  }

  it("names the deal and both stages, and everything else a win changes", async () => {
    mockApi({ ...deals("negotiation"), "GET /meta": META, "GET /contacts/5": CONTACTS[0] });
    const { card: shown } = await card("move_deal", { deal_id: 1, stage: "won" });
    expect(shown).toEqual({
      question: "Move Acme renewal from Negotiation to Won?",
      details: ["Close date will be set to today.", "Probability will be 100%.", "Sam Carter will become a customer."],
      confirmLabel: "Move deal",
    });
  });

  it("names no one on a win with no main contact, or with one who's already a customer", async () => {
    mockApi({ ...deals("negotiation", null), "GET /meta": META });
    expect((await card("move_deal", { deal_id: 1, stage: "won" })).card.details).toHaveLength(2);
    mockApi({ ...deals("negotiation"), "GET /meta": META, "GET /contacts/5": CONTACTS[1] });
    expect((await card("move_deal", { deal_id: 1, stage: "won" })).card.details).toHaveLength(2);
  });

  it("says a loss closes it today, and an open stage changes only the probability", async () => {
    mockApi({ ...deals("negotiation"), "GET /meta": META, "GET /contacts/5": CONTACTS[0] });
    expect((await card("move_deal", { deal_id: 1, stage: "lost" })).card.details).toEqual([
      "Close date will be set to today.",
      "Probability will be 0%.",
    ]);
    expect((await card("move_deal", { deal_id: 1, stage: "proposal" })).card.details).toEqual([
      "Probability will be 40%.",
    ]);
  });

  it("saves only the stage, as the deal form's rules expect, and says what changed in P8's words", async () => {
    const won = deal(1, "Acme renewal", "won", "2026-12-12");
    const calls = mockApi({
      ...deals("negotiation"),
      "GET /meta": META,
      "GET /contacts/5": CONTACTS[0],
      "PATCH /deals/1": won,
    });
    const prepared = await card("move_deal", { deal_id: 1, stage: "won" });
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
    expect(await prepared.save()).toEqual({
      line: "Marked as Won. Close date set to today. Sam Carter is now a customer.",
      result: won,
    });
    expect(calls.at(-1)).toEqual({ method: "PATCH", path: "/deals/1", body: { stage: "won" } });
  });

  it("gives no card for a deal already at that stage", async () => {
    mockApi(deals("won"));
    expect(await prepare("move_deal", { deal_id: 1, stage: "won" })).toEqual({
      refused: "Acme renewal is already at Won.",
    });
  });

  it("reports a deal that doesn't exist", async () => {
    mockApi({});
    await expect(prepare("move_deal", { deal_id: 1, stage: "won" })).rejects.toBeInstanceOf(ApiError);
  });
});

describe("log_activity", () => {
  it("needs exactly one of a contact and a deal", () => {
    const args = tool("log_activity").args;
    expect(args.safeParse({ type: "note", description: "Hi" }).success).toBe(false);
    expect(args.safeParse({ contact_id: 5, deal_id: 1, type: "note", description: "Hi" }).success).toBe(false);
    expect(args.safeParse({ contact_id: 5, type: "note", description: "Hi" }).success).toBe(true);
  });

  it("needs some text", () => {
    expect(tool("log_activity").args.safeParse({ deal_id: 1, type: "note", description: "  " }).success).toBe(false);
  });

  it("shows the type, the deal's name, the text as it will be saved and the follow-up date", async () => {
    mockApi({ "GET /deals/1": DEALS[0] });
    const args = { deal_id: 1, type: "note", description: "  Asked for a discount  ", follow_up_date: "2026-12-19" };
    expect((await card("log_activity", args)).card).toEqual({
      question: "Log a note on Acme renewal?",
      details: ["Asked for a discount", "Follow-up: Dec 19, 2026"],
      confirmLabel: "Log note",
    });
  });

  it("names the contact for an email on a contact, with no follow-up", async () => {
    mockApi({ "GET /contacts/5": CONTACTS[0] });
    const shown = (await card("log_activity", { contact_id: 5, type: "email", description: "Sent the quote" })).card;
    expect(shown).toEqual({
      question: "Log an email on Sam Carter?",
      details: ["Sent the quote"],
      confirmLabel: "Log email",
    });
  });

  it("saves it as happening now", async () => {
    const calls = mockApi({ "GET /contacts/5": CONTACTS[0], "POST /activities": { id: 90 } });
    const prepared = await card("log_activity", { contact_id: 5, type: "call", description: "Rang them" });
    expect(await prepared.save()).toEqual({ line: "Call logged.", result: { id: 90 } });
    expect(calls.at(-1)).toEqual({
      method: "POST",
      path: "/activities",
      body: {
        contact_id: 5,
        type: "call",
        description: "Rang them",
        occurred_at: NOW.toISOString(),
        follow_up_date: null,
        follow_up_done: false,
      },
    });
  });
});

describe("mark_follow_up_done", () => {
  beforeEach(() => {
    mockApi({ "GET /dashboard": { follow_ups: { items: [FOLLOW_UP] } }, "PATCH /activities/31": { id: 31 } });
  });

  it("shows the follow-up's text, its deal and its date", async () => {
    expect((await card("mark_follow_up_done", { activity_id: 31 })).card).toEqual({
      question: "Mark this follow-up done?",
      details: ["Send revised quote, on Acme renewal, due Dec 3, 2026."],
      confirmLabel: "Mark done",
    });
  });

  it("marks it done once confirmed", async () => {
    const prepared = await card("mark_follow_up_done", { activity_id: 31 });
    expect(await prepared.save()).toEqual({ line: "Follow-up marked done.", result: { id: 31 } });
  });

  it("gives no card for a follow-up that's done or doesn't exist", async () => {
    expect(await prepare("mark_follow_up_done", { activity_id: 32 })).toEqual({
      refused: "There's no follow-up waiting with that id. It may be done already.",
    });
  });
});

describe("the tools", () => {
  it("are the eleven in the spec, and make only the changes CP12 allows", () => {
    expect(crmTools.map((item) => item.name)).toHaveLength(11);
    expect(crmTools.filter((item) => item.kind === "change").map((item) => item.name)).toEqual([
      "move_deal",
      "log_activity",
      "mark_follow_up_done",
    ]);
  });

  it("use only plain schema keywords, which every free model accepts", () => {
    const plain = new Set(["type", "properties", "required", "additionalProperties", "enum", "description"]);
    const limits = new Set(["minimum", "maximum", "minLength"]);
    const keywords = new Set<string>();
    const collect = (schema: Record<string, unknown>) => {
      Object.keys(schema).forEach((key) => keywords.add(key));
      Object.values((schema.properties ?? {}) as Record<string, Record<string, unknown>>).forEach(collect);
    };
    toolSpecs(crmTools).forEach((spec) => collect(spec.function.parameters as Record<string, unknown>));
    expect([...keywords].filter((key) => !plain.has(key) && !limits.has(key))).toEqual([]);
  });
});
