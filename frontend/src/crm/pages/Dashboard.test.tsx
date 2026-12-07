import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { META, mockApi, renderRoute, user } from "../../test-utils";
import type { Dashboard, TimelineEntry } from "../queries";

/** Reports a size straight away, as a browser does once it has laid the page out, so the charts draw. */
class LaidOut {
  private readonly report: ResizeObserverCallback;
  constructor(report: ResizeObserverCallback) {
    this.report = report;
  }
  observe() {
    this.report([{ contentRect: { width: 640, height: 280 } } as ResizeObserverEntry], this as never);
  }
  unobserve() {}
  disconnect() {}
}

const LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const MONTHS = LABELS.map((label, index) => ({
  month: `2026-${String(index + 1).padStart(2, "0")}`,
  label,
  revenue: (index + 1) * 1000,
  deals: index % 3,
}));

const RECENT: TimelineEntry[] = [
  {
    kind: "activity",
    id: 9,
    at: "2026-12-06T15:20:00Z",
    type: "call",
    description: "Called about the renewal",
    follow_up_date: null,
    follow_up_done: false,
    about: { kind: "deal", id: 5, name: "Annual support" },
  },
  {
    kind: "stage_change",
    id: 4,
    at: "2026-12-05T10:00:00Z",
    type: null,
    description: "Moved from Qualified to Proposal",
    follow_up_date: null,
    follow_up_done: false,
    about: { kind: "deal", id: 5, name: "Annual support" },
  },
];

const FIGURES: Dashboard = {
  today: "2026-12-07",
  overdue_follow_ups: 1,
  late_deals: 2,
  revenue_this_month: 12000,
  revenue_last_month: 11000,
  deals_won_this_month: 2,
  deals_won_last_month: 1,
  open_pipeline: 84500,
  open_deals: 6,
  expected_revenue: 30120,
  expected_share: 36,
  months: MONTHS,
  band: [
    { stage: "new", value: 10000, count: 2 },
    { stage: "qualified", value: 20000, count: 1 },
    { stage: "proposal", value: 36000, count: 2 },
    { stage: "negotiation", value: 18500, count: 1 },
  ],
  funnel: [
    { stage: "new", value: 200000, carried: null },
    { stage: "qualified", value: 150000, carried: 75 },
    { stage: "proposal", value: 90000, carried: 60 },
    { stage: "negotiation", value: 50000, carried: 56 },
    { stage: "won", value: 30000, carried: 60 },
  ],
  follow_ups: {
    overdue: 1,
    upcoming: 2,
    items: [
      {
        id: 1,
        description: "Send the proposal",
        follow_up_date: "2026-12-01",
        overdue: true,
        about: { kind: "deal", id: 5, name: "Annual support" },
      },
      {
        id: 2,
        description: "Call back",
        follow_up_date: "2026-12-07",
        overdue: false,
        about: { kind: "contact", id: 11, name: "Sam Carter" },
      },
      {
        id: 3,
        description: "Check in",
        follow_up_date: "2026-12-20",
        overdue: false,
        about: { kind: "contact", id: 11, name: "Sam Carter" },
      },
    ],
  },
  recent: RECENT,
};

const NOTHING_YET: Dashboard = {
  ...FIGURES,
  overdue_follow_ups: 0,
  late_deals: 0,
  revenue_this_month: 0,
  revenue_last_month: 0,
  deals_won_this_month: 0,
  deals_won_last_month: 0,
  open_pipeline: 0,
  open_deals: 0,
  expected_revenue: 0,
  expected_share: 0,
  months: MONTHS.map((month) => ({ ...month, revenue: 0, deals: 0 })),
  band: FIGURES.band.map((stage) => ({ ...stage, value: 0, count: 0 })),
  funnel: FIGURES.funnel.map((stage) => ({ ...stage, value: 0, carried: null })),
  follow_ups: { overdue: 0, upcoming: 0, items: [] },
  recent: [],
};

function section(name: string) {
  return screen.getByRole("region", { name });
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", LaidOut);
});

describe("the dashboard", () => {
  it("sums up what needs doing, and this month's figures against last month's", async () => {
    mockApi({ "GET /meta": META, "GET /dashboard": FIGURES });
    renderRoute("/");

    expect((await screen.findByTestId("summary")).textContent).toBe("1 follow-up overdue and 2 deals running late.");
    expect(screen.getByTestId("revenue-this-month").textContent).toBe("$12,000");
    expect(screen.getByTestId("revenue-last-month").textContent).toBe("November $11,000");
    expect(screen.getByTestId("deals-this-month").textContent).toBe("2");
    expect(screen.getByTestId("deals-last-month").textContent).toBe("November 1");
    expect(section("Open pipeline").textContent).toContain("$84,500");
    expect(section("Open pipeline").textContent).toContain("6 open deals");
    expect(section("Open pipeline").textContent).toContain("36% of open pipeline");
    expect(screen.getByTestId("band-proposal").textContent).toBe("Proposal$36,0002 deals");
  });

  it("draws the charts, each with a description for screen readers", async () => {
    mockApi({ "GET /meta": META, "GET /dashboard": FIGURES });
    renderRoute("/");
    await screen.findByTestId("summary");

    const revenue = screen.getByRole("img", { name: /Revenue won per month.*ending at \$12,000 so far/ });
    const won = screen.getByRole("img", { name: /Deals won per month.*with 2 so far this month/ });
    const funnel = screen.getByRole("img", { name: /Sales funnel.*New \$200,000.*Won \$30,000/ });
    await waitFor(() => {
      for (const chart of [revenue, won, funnel]) expect(chart.querySelector("svg")).not.toBeNull();
    });
    expect(funnel.textContent).toContain("75%");
    expect(within(section("Revenue won")).getByRole("table", { hidden: true }).textContent).toContain("Dec$12,0002");
  });

  it("lists follow-ups, marking the overdue ones and today's", async () => {
    mockApi({ "GET /meta": META, "GET /dashboard": FIGURES });
    renderRoute("/");

    const rows = await within(await screen.findByRole("region", { name: "Follow-ups" })).findAllByTestId("follow-up");
    expect(screen.getByTestId("follow-up-counts").textContent).toBe("1 overdue, 2 upcoming");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Send the proposalAnnual supportOverdueDec 1",
      "Call backSam CarterToday",
      "Check inSam CarterDec 20",
    ]);
    expect(within(rows[0]).getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
  });

  it("marks a follow-up done when it's ticked", async () => {
    const calls = mockApi({
      "GET /meta": META,
      "GET /dashboard": FIGURES,
      "PATCH /activities/1": { id: 1, follow_up_done: true },
    });
    renderRoute("/");

    await user().click(await screen.findByRole("checkbox", { name: "Mark Send the proposal done" }));
    await waitFor(() =>
      expect(calls).toContainEqual({ method: "PATCH", path: "/activities/1", body: { follow_up_done: true } }),
    );
  });

  it("lists recent activity, linked to what it's about", async () => {
    mockApi({ "GET /meta": META, "GET /dashboard": FIGURES });
    renderRoute("/");

    const entries = await within(await screen.findByRole("region", { name: "Recent activity" })).findAllByTestId(
      "recent-entry",
    );
    expect(entries).toHaveLength(2);
    expect(entries[0].textContent).toContain("Called about the renewal");
    expect(within(entries[1]).getByRole("link", { name: "Annual support" }).getAttribute("href")).toBe("/deals/5");
  });

  it("says where things will show while there's nothing yet", async () => {
    mockApi({ "GET /meta": META, "GET /dashboard": NOTHING_YET });
    renderRoute("/");

    expect((await screen.findByTestId("summary")).textContent).toBe("No follow-ups overdue and no deals running late.");
    for (const message of [
      "Revenue will show here once you've won a deal.",
      "Wins will show here month by month.",
      "Deals will show here once you've added some.",
      "No follow-ups due.",
      "Nothing has happened yet.",
    ]) {
      expect(screen.getByText(message)).toBeTruthy();
    }
    expect(screen.getByTestId("band-new").style.flex).toBe("1 1 0px");
  });

  it("says so if the figures can't load, and can try again", async () => {
    let broken = true;
    mockApi({
      "GET /meta": META,
      "GET /dashboard": () => (broken ? { status: 500, body: { detail: "Something went wrong." } } : { body: FIGURES }),
    });
    renderRoute("/");

    await screen.findByRole("button", { name: "Try again" });
    expect(screen.queryByTestId("summary")).toBeNull();
    broken = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("summary")).toBeTruthy();
  });
});
