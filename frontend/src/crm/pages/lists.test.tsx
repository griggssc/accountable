import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { META, mockApi, renderRoute, user } from "../../test-utils";
import type { ContactRow, Deal, OrganizationRow } from "../queries";

const FAILED = () => ({ status: 500, body: { detail: "Something went wrong." } });

const ORGANIZATIONS: OrganizationRow[] = [
  {
    id: 1,
    name: "Harbor & Pine",
    website: "https://harborpine.example",
    industry: "Hospitality",
    notes: null,
    contact_count: 2,
    open_deal_count: 1,
    open_value: 36000,
    last_activity: "2026-10-30",
  },
  {
    id: 2,
    name: "Lantern Hotels",
    website: null,
    industry: null,
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
    open_value: 0,
    last_activity: null,
  },
];

const CONTACTS: ContactRow[] = [
  {
    id: 11,
    name: "Sam Carter",
    email: "sam@harborpine.example",
    phone: "555-0101",
    job_title: "Owner",
    organization_id: 1,
    organization_name: "Harbor & Pine",
    status: "lead",
    last_activity: "2026-10-30",
  },
  {
    id: 12,
    name: "Riley Park",
    email: null,
    phone: null,
    job_title: null,
    organization_id: null,
    organization_name: null,
    status: "customer",
    last_activity: null,
  },
];

function deal(id: number, name: string, stage: Deal["stage"], closeDate: string, extra: Partial<Deal> = {}): Deal {
  return {
    id,
    name,
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 11,
    main_contact_name: "Sam Carter",
    stage,
    value: 36000,
    probability: 40,
    expected_revenue: 14400,
    close_date: closeDate,
    position: 0,
    ...extra,
  };
}

const DEALS: Deal[] = [
  deal(5, "Annual support", "proposal", "2020-01-15"),
  deal(6, "Spring refit", "won", "2026-03-02", {
    organization_id: null,
    organization_name: null,
    main_contact_id: null,
    main_contact_name: null,
  }),
  deal(7, "Rooftop bar", "new", "2099-06-01"),
];

const READS = {
  "GET /meta": META,
  "GET /organizations": ORGANIZATIONS,
  "GET /contacts": CONTACTS,
  "GET /deals": DEALS,
};

async function rowOf(name: string) {
  return (await screen.findByRole("link", { name })).closest("tr")!;
}

async function closeDialog() {
  await user().click(screen.getByRole("button", { name: "Cancel" }));
}

describe("Organizations", () => {
  it("lists each organization with its figures", async () => {
    mockApi(READS);
    renderRoute("/organizations");

    const row = await rowOf("Harbor & Pine");
    expect(within(row).getByRole("link", { name: "harborpine.example" }).getAttribute("href")).toBe(
      "https://harborpine.example",
    );
    expect(row.textContent).toContain("Hospitality");
    expect(row.textContent).toContain("$36,000");
    expect(row.textContent).toContain("Oct 30, 2026");
    expect((await rowOf("Lantern Hotels")).textContent).toContain("$0");
  });

  it("opens the form to add one, and the dialogs to edit or delete each one", async () => {
    mockApi({ ...READS, "GET /organizations/1/delete-impact": { contacts: 2, deals: 1 } });
    renderRoute("/organizations");

    await user().click(await screen.findByRole("button", { name: "Add organization" }));
    expect(screen.getByRole("dialog", { name: "Add organization" })).toBeTruthy();
    await closeDialog();

    await user().click(screen.getByRole("button", { name: "Edit Harbor & Pine" }));
    expect(screen.getByRole("dialog", { name: "Edit organization" })).toBeTruthy();
    await closeDialog();

    await user().click(screen.getByRole("button", { name: "Delete Harbor & Pine" }));
    expect(await screen.findByRole("alertdialog", { name: "Delete Harbor & Pine?" })).toBeTruthy();
  });

  it("says so if the list can't load, and can try again", async () => {
    let broken = true;
    mockApi({ ...READS, "GET /organizations": () => (broken ? FAILED() : { body: ORGANIZATIONS }) });
    renderRoute("/organizations");

    await screen.findByRole("button", { name: "Try again" });
    expect(screen.queryByRole("link", { name: "Harbor & Pine" })).toBeNull();
    broken = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Harbor & Pine" })).toBeTruthy();
  });
});

describe("Contacts", () => {
  it("lists each contact, with None for a blank organization", async () => {
    mockApi(READS);
    renderRoute("/contacts");

    const sam = await rowOf("Sam Carter");
    for (const text of ["Harbor & Pine", "Owner", "sam@harborpine.example", "555-0101", "Lead", "Oct 30, 2026"]) {
      expect(sam.textContent).toContain(text);
    }
    const riley = await rowOf("Riley Park");
    expect(riley.textContent).toContain("None");
    expect(riley.textContent).toContain("Customer");
  });

  it("filters by status, with a count for each", async () => {
    mockApi(READS);
    renderRoute("/contacts");
    await rowOf("Sam Carter");

    const filter = screen.getByRole("group", { name: "Filter by status" });
    const counts = within(filter)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(counts).toEqual(["All2", "Lead1", "Qualified0", "Customer1"]);

    await user().click(within(filter).getByRole("button", { name: /Customer/ }));
    expect(
      within(filter)
        .getByRole("button", { name: /Customer/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.queryByRole("link", { name: "Sam Carter" })).toBeNull();
    expect(screen.getByRole("link", { name: "Riley Park" })).toBeTruthy();

    await user().click(within(filter).getByRole("button", { name: /All/ }));
    expect(await screen.findByRole("link", { name: "Sam Carter" })).toBeTruthy();
  });

  it("opens the form to add one, and the dialogs to edit or delete each one", async () => {
    mockApi({ ...READS, "GET /contacts/11/delete-impact": { deals: 1, activities: 3 } });
    renderRoute("/contacts");

    await user().click(await screen.findByRole("button", { name: "Add contact" }));
    expect(await screen.findByRole("dialog", { name: "Add contact" })).toBeTruthy();
    await closeDialog();

    await user().click(screen.getByRole("button", { name: "Edit Sam Carter" }));
    expect(await screen.findByRole("dialog", { name: "Edit contact" })).toBeTruthy();
    await closeDialog();

    await user().click(screen.getByRole("button", { name: "Delete Sam Carter" }));
    expect(await screen.findByRole("alertdialog", { name: "Delete Sam Carter?" })).toBeTruthy();
  });

  it("says so if the list can't load, and can try again", async () => {
    let broken = true;
    mockApi({ ...READS, "GET /contacts": () => (broken ? FAILED() : { body: CONTACTS }) });
    renderRoute("/contacts");

    await screen.findByRole("button", { name: "Try again" });
    broken = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Sam Carter" })).toBeTruthy();
  });
});

describe("Deals", () => {
  it("lists each deal, marking late ones and blank links", async () => {
    mockApi(READS);
    renderRoute("/deals");

    const late = await rowOf("Annual support");
    for (const text of ["Harbor & Pine", "Sam Carter", "Proposal", "$36,000", "40%", "$14,400", "Late"]) {
      expect(late.textContent).toContain(text);
    }
    expect((await rowOf("Rooftop bar")).textContent).not.toContain("Late");

    const won = await rowOf("Spring refit");
    expect(within(won).getAllByText("None")).toHaveLength(2);
    expect(won.textContent).not.toContain("$14,400");
  });

  it("shows won deals only from the dashboard's links, with a button to show every stage", async () => {
    mockApi(READS);
    renderRoute("/deals?stage=won");

    expect(await screen.findByRole("link", { name: "Spring refit" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Annual support" })).toBeNull();

    await user().click(screen.getByRole("button", { name: "Show every stage" }));
    expect(await screen.findByRole("link", { name: "Annual support" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show every stage" })).toBeNull();
  });

  it("opens the form to add one, and the dialogs to edit or delete each one", async () => {
    mockApi({ ...READS, "GET /deals/5/delete-impact": { activities: 2, stage_changes: 1, won: false, value: 36000 } });
    renderRoute("/deals");

    await user().click(await screen.findByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeTruthy();
    await closeDialog();

    await user().click(screen.getByRole("button", { name: "Edit Annual support" }));
    expect(await screen.findByRole("dialog", { name: "Edit deal" })).toBeTruthy();
    await closeDialog();

    await user().click(screen.getByRole("button", { name: "Delete Annual support" }));
    expect(await screen.findByRole("alertdialog", { name: "Delete Annual support?" })).toBeTruthy();
  });

  it("says so if the list can't load, and can try again", async () => {
    let broken = true;
    mockApi({ ...READS, "GET /deals": () => (broken ? FAILED() : { body: DEALS }) });
    renderRoute("/deals");

    await screen.findByRole("button", { name: "Try again" });
    broken = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Annual support" })).toBeTruthy();
  });
});
