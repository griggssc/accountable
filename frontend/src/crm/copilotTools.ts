import { z } from "zod";

import { api } from "../lib/api";
import { change, lookUp, type Tool } from "../lib/copilot";
import { formatDate, formatShortDate, todayIso } from "../lib/dates";
import { capitalize } from "../lib/words";
import { STAGE_NAMES, isLate, isOpen, moveForecast } from "./deals";
import type {
  Activity,
  ActivityType,
  ContactDetail,
  ContactRow,
  Dashboard,
  Deal,
  Meta,
  OrganizationRow,
  Status,
} from "./queries";

/** Lists return at most this many rows, so a large database can't overflow the model. */
export const MOST_ROWS = 50;
const TIMELINE_ENTRIES = 50;

// Plain types, enums and optional fields only, because some free models reject other schema keywords.
const STAGE = z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"]);
const STATUS = z.enum(["lead", "qualified", "customer"]);
const ID = z.int().describe("The record's id");
const SEARCH = z.string().optional().describe("Text to look for in any text field, ignoring case");
const DATE = z
  .string()
  .refine((text) => /^\d{4}-\d{2}-\d{2}$/.test(text), "Use a date like 2026-10-31")
  .describe("A date, as YYYY-MM-DD");

const STATUS_NOUNS: Record<Status, string> = { lead: "leads", qualified: "qualified contacts", customer: "customers" };
const RECORD_PATHS = { organization: "organizations", contact: "contacts", deal: "deals" };

/** T2's search: any of the text fields, ignoring case. */
function matches(fields: (string | null)[], search: string | undefined) {
  if (!search) return true;
  const wanted = search.toLowerCase();
  return fields.some((field) => field?.toLowerCase().includes(wanted));
}

function firstRows<T>(rows: T[]) {
  return { found: rows.length, rows: rows.slice(0, MOST_ROWS) };
}

function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name);
}

const matching = (search?: string) => (search ? ` matching "${search}"` : "");

function closingWords(from?: string, to?: string) {
  if (from && to)
    return ` closing ${from.slice(0, 4) === to.slice(0, 4) ? formatShortDate(from) : formatDate(from)} to ${formatDate(to)}`;
  if (from) return ` closing from ${formatDate(from)}`;
  return to ? ` closing by ${formatDate(to)}` : "";
}

const dealFilters = z.object({
  search: SEARCH,
  stage: STAGE.optional(),
  state: z.enum(["open", "closed"]).optional().describe("Open is New to Negotiation. Closed is Won or Lost."),
  late: z.boolean().optional().describe("Only late deals: open, with a close date before today"),
  close_from: DATE.optional().describe("Close date on or after this date, as YYYY-MM-DD"),
  close_to: DATE.optional().describe("Close date on or before this date, as YYYY-MM-DD"),
});
type DealFilters = z.output<typeof dealFilters>;

function dealMatches(deal: Deal, filters: DealFilters, today: string): boolean {
  return [
    !filters.stage || deal.stage === filters.stage,
    !filters.state || isOpen(deal.stage) === (filters.state === "open"),
    !filters.late || isLate(deal, today),
    !filters.close_from || deal.close_date >= filters.close_from,
    !filters.close_to || deal.close_date <= filters.close_to,
    matches([deal.name, deal.organization_name, deal.main_contact_name, STAGE_NAMES[deal.stage]], filters.search),
  ].every(Boolean);
}

function dealWords({ search, stage, state, late, close_from, close_to }: DealFilters) {
  const kind = late ? "late deals" : state ? `${state} deals` : "deals";
  const at = stage ? ` at ${STAGE_NAMES[stage]}` : "";
  return `Looked up ${kind}${at}${matching(search)}${closingWords(close_from, close_to)}`;
}

const lookUps = [
  lookUp({
    name: "get_dashboard",
    description:
      "The dashboard: revenue and deals won this month and last month, the open pipeline, expected revenue, " +
      "late deals, the follow-ups not yet done with their activity ids, the funnel and recent activity.",
    args: z.object({}),
    label: () => "Looked at the dashboard",
    run: () => api<Dashboard>("/dashboard"),
  }),
  lookUp({
    name: "find_organizations",
    description: `Organizations, with their contact count, open deals, open value and last activity. At most ${MOST_ROWS} rows, with the number found.`,
    args: z.object({ search: SEARCH }),
    label: ({ search }) => `Looked up organizations${matching(search)}`,
    run: async ({ search }) => {
      const rows = await api<OrganizationRow[]>("/organizations");
      return firstRows(rows.filter((row) => matches([row.name, row.industry, row.website], search)).sort(byName));
    },
  }),
  lookUp({
    name: "find_contacts",
    description: `Contacts, with their organization, status and last activity. At most ${MOST_ROWS} rows, with the number found.`,
    args: z.object({ search: SEARCH, status: STATUS.optional() }),
    label: ({ search, status }) => `Looked up ${status ? STATUS_NOUNS[status] : "contacts"}${matching(search)}`,
    run: async ({ search, status }) => {
      const rows = await api<ContactRow[]>("/contacts");
      const fields = (row: ContactRow) => [
        row.name,
        row.organization_name,
        row.job_title,
        row.email,
        row.phone,
        row.status,
      ];
      const found = rows.filter((row) => (!status || row.status === status) && matches(fields(row), search));
      return firstRows(found.sort(byName));
    },
  }),
  lookUp({
    name: "find_deals",
    description:
      "Deals, with their stage, value in whole dollars, probability, expected revenue and close date, earliest " +
      `close date first. At most ${MOST_ROWS} rows, with the number found.`,
    args: dealFilters,
    label: dealWords,
    run: async (filters) => {
      const today = todayIso();
      const rows = await api<Deal[]>("/deals");
      const found = rows.filter((deal) => dealMatches(deal, filters, today));
      return firstRows(found.sort((a, b) => a.close_date.localeCompare(b.close_date)));
    },
  }),
  lookUp({
    name: "get_organization",
    description: "One organization, with its contacts and deals.",
    args: z.object({ id: ID }),
    label: ({ id }) => `Looked up organization ${id}`,
    run: ({ id }) => api(`/organizations/${id}`),
  }),
  lookUp({
    name: "get_contact",
    description: "One contact, with the deals where they're the main contact.",
    args: z.object({ id: ID }),
    label: ({ id }) => `Looked up contact ${id}`,
    run: ({ id }) => api(`/contacts/${id}`),
  }),
  lookUp({
    name: "get_deal",
    description: "One deal.",
    args: z.object({ id: ID }),
    label: ({ id }) => `Looked up deal ${id}`,
    run: ({ id }) => api(`/deals/${id}`),
  }),
  lookUp({
    name: "get_timeline",
    description: `The newest ${TIMELINE_ENTRIES} entries on an organization's, contact's or deal's timeline: its notes, calls, emails and stage changes, with the total.`,
    args: z.object({ record: z.enum(["organization", "contact", "deal"]), id: ID }),
    label: ({ record, id }) => `Looked up the timeline of ${record} ${id}`,
    run: ({ record, id }) => api(`/${RECORD_PATHS[record]}/${id}/timeline?limit=${TIMELINE_ENTRIES}&offset=0`),
  }),
];

const moveDeal = change({
  name: "move_deal",
  description:
    "Moves a deal to another stage, following the app's rules. The user is shown what will change and confirms it.",
  args: z.object({ deal_id: ID, stage: STAGE }),
  label: ({ deal_id, stage }) => `Prepared to move deal ${deal_id} to ${STAGE_NAMES[stage]}`,
  prepare: async ({ deal_id, stage }) => {
    const deal = await api<Deal>(`/deals/${deal_id}`);
    if (deal.stage === stage) return { refused: `${deal.name} is already at ${STAGE_NAMES[stage]}.` };
    const contactId = deal.main_contact_id;
    const [meta, mainContact] = await Promise.all([
      api<Meta>("/meta"),
      contactId === null ? null : api<ContactDetail>(`/contacts/${contactId}`),
    ]);
    const forecast = moveForecast(deal, stage, meta.stages, mainContact);
    return {
      card: { question: forecast.question, details: forecast.changes, confirmLabel: "Move deal" },
      save: async () => {
        const saved = await api<Deal>(`/deals/${deal_id}`, { method: "PATCH", body: { stage } });
        return { line: forecast.afterSave(saved), result: saved };
      },
    };
  },
});

const activityArgs = z
  .object({
    contact_id: ID.optional().describe("The contact it's about. Give this or deal_id, not both."),
    deal_id: ID.optional().describe("The deal it's about. Give this or contact_id, not both."),
    type: z.enum(["note", "call", "email"]),
    description: z.string().trim().min(1, "Write what happened"),
    follow_up_date: DATE.optional().describe("When to follow up, as YYYY-MM-DD"),
  })
  .refine((args) => (args.contact_id === undefined) !== (args.deal_id === undefined), {
    message: "Give a contact_id or a deal_id, not both",
  });

const withArticle = (type: ActivityType) => (type === "email" ? "an email" : `a ${type}`);

const logActivity = change({
  name: "log_activity",
  description:
    "Logs a note, call or email on one contact or one deal, as happening now, with an optional follow-up date.",
  args: activityArgs,
  label: ({ type, contact_id, deal_id }) =>
    `Prepared to log ${withArticle(type)} on ${deal_id === undefined ? `contact ${contact_id}` : `deal ${deal_id}`}`,
  prepare: async ({ type, contact_id, deal_id, description, follow_up_date }) => {
    const link = deal_id === undefined ? { contact_id } : { deal_id };
    const about = await api<{ name: string }>(deal_id === undefined ? `/contacts/${contact_id}` : `/deals/${deal_id}`);
    const details = follow_up_date ? [description, `Follow-up: ${formatDate(follow_up_date)}`] : [description];
    return {
      card: { question: `Log ${withArticle(type)} on ${about.name}?`, details, confirmLabel: `Log ${type}` },
      save: async () => {
        const body = {
          ...link,
          type,
          description,
          occurred_at: new Date().toISOString(),
          follow_up_date: follow_up_date ?? null,
          follow_up_done: false,
        };
        const saved = await api<Activity>("/activities", { method: "POST", body });
        return { line: `${capitalize(type)} logged.`, result: saved };
      },
    };
  },
});

const markFollowUpDone = change({
  name: "mark_follow_up_done",
  description: "Marks a follow-up done, by its activity id from the dashboard's follow-ups.",
  args: z.object({ activity_id: ID }),
  label: ({ activity_id }) => `Prepared to mark follow-up ${activity_id} done`,
  prepare: async ({ activity_id }) => {
    // There's no route for one activity, and the dashboard lists every follow-up not yet done.
    const dashboard = await api<Dashboard>("/dashboard");
    const item = dashboard.follow_ups.items.find((followUp) => followUp.id === activity_id);
    if (!item) return { refused: "There's no follow-up waiting with that id. It may be done already." };
    return {
      card: {
        question: "Mark this follow-up done?",
        details: [`${item.description}, on ${item.about.name}, due ${formatDate(item.follow_up_date)}.`],
        confirmLabel: "Mark done",
      },
      save: async () => {
        const body = { follow_up_done: true };
        const saved = await api<Activity>(`/activities/${activity_id}`, { method: "PATCH", body });
        return { line: "Follow-up marked done.", result: saved };
      },
    };
  },
});

/** The CRM's tools for the Copilot: look-ups first, then the only changes it can make (CP12). */
export const crmTools: Tool[] = [...lookUps, moveDeal, logActivity, markFollowUpDone];
