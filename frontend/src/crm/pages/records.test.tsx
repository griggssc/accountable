import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { META, mockApi, renderRoute, user } from "../../test-utils";
import type { ContactDetail, Deal, OrganizationDetail } from "../queries";

const FAILED = () => ({ status: 500, body: { detail: "Something went wrong." } });
const EMPTY_TIMELINE = { entries: [], total: 0 };
const timeline = (path: string) => `GET ${path}/timeline?limit=50&offset=0`;

const ORGANIZATION: OrganizationDetail = {
  id: 1,
  name: "Harbor & Pine",
  website: "https://harborpine.example",
  industry: "Hospitality",
  notes: "Family-run, three sites.",
  contacts: [{ id: 11, name: "Sam Carter", job_title: "Owner", status: "customer" }],
  deals: [{ id: 5, name: "Annual support", stage: "proposal", value: 36000, close_date: "2026-12-18" }],
};

const BARE_ORGANIZATION: OrganizationDetail = {
  id: 2,
  name: "Lantern Hotels",
  website: null,
  industry: null,
  notes: null,
  contacts: [],
  deals: [],
};

const CONTACT: ContactDetail = {
  id: 11,
  name: "Sam Carter",
  email: "sam@harborpine.example",
  phone: "555-0101",
  job_title: "Owner",
  organization_id: 1,
  organization_name: "Harbor & Pine",
  status: "customer",
  deals: [{ id: 5, name: "Annual support", stage: "proposal", value: 36000, close_date: "2026-12-18" }],
};

const BARE_CONTACT: ContactDetail = {
  id: 12,
  name: "Riley Park",
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization_name: null,
  status: "lead",
  deals: [],
};

const DEAL: Deal = {
  id: 5,
  name: "Annual support",
  organization_id: 1,
  organization_name: "Harbor & Pine",
  main_contact_id: 11,
  main_contact_name: "Sam Carter",
  stage: "proposal",
  value: 36000,
  probability: 40,
  expected_revenue: 14400,
  close_date: "2020-01-15",
  position: 0,
};

const WON_DEAL: Deal = {
  ...DEAL,
  id: 6,
  name: "Spring refit",
  organization_id: null,
  organization_name: null,
  main_contact_id: null,
  main_contact_name: null,
  stage: "won",
  probability: 100,
};

const READS = {
  "GET /meta": META,
  "GET /organizations": [{ id: 1, name: "Harbor & Pine" }],
  "GET /contacts": [{ id: 11, name: "Sam Carter", organization_id: 1, organization_name: "Harbor & Pine" }],
  "GET /deals": [],
  "GET /organizations/1": ORGANIZATION,
  "GET /organizations/2": BARE_ORGANIZATION,
  "GET /contacts/11": CONTACT,
  "GET /contacts/12": BARE_CONTACT,
  "GET /deals/5": DEAL,
  "GET /deals/6": WON_DEAL,
  [timeline("/organizations/1")]: EMPTY_TIMELINE,
  [timeline("/organizations/2")]: EMPTY_TIMELINE,
  [timeline("/contacts/11")]: EMPTY_TIMELINE,
  [timeline("/contacts/12")]: EMPTY_TIMELINE,
  [timeline("/deals/5")]: EMPTY_TIMELINE,
  [timeline("/deals/6")]: EMPTY_TIMELINE,
};

function panel(name: string) {
  return screen.getByRole("region", { name });
}

function detail(label: string) {
  return within(panel("Details")).getByText(label).nextElementSibling as HTMLElement;
}

async function openAndClose(button: string, dialog: string) {
  await user().click(screen.getByRole("button", { name: button }));
  expect(await screen.findByRole("dialog", { name: dialog })).toBeTruthy();
  await user().click(screen.getByRole("button", { name: "Cancel" }));
}

async function deleteAndLand(word: string, path: string, heading: string) {
  await user().click(screen.getByRole("button", { name: "Delete" }));
  await user().click(await screen.findByRole("button", { name: `Delete ${word}` }));
  expect(await screen.findByRole("heading", { name: heading })).toBeTruthy();
  expect(screen.getByRole("link", { name: heading, current: "page" }).getAttribute("href")).toBe(path);
}

describe("an organization's page", () => {
  it("shows its details, contacts and deals", async () => {
    mockApi(READS);
    renderRoute("/organizations/1");

    expect(await screen.findByRole("heading", { name: "Harbor & Pine" })).toBeTruthy();
    expect(within(detail("Website")).getByRole("link").getAttribute("href")).toBe("https://harborpine.example");
    expect(detail("Industry").textContent).toBe("Hospitality");
    expect(screen.getByText("Family-run, three sites.")).toBeTruthy();
    expect(panel("Contacts").textContent).toContain("Owner");
    expect(within(panel("Contacts")).getByRole("link", { name: "Sam Carter" }).getAttribute("href")).toBe(
      "/contacts/11",
    );
    expect(panel("Deals").textContent).toContain("$36,000");
    expect(await screen.findByText("Nothing has happened here yet.")).toBeTruthy();
  });

  it("shows None and empty lists for one with nothing filled in", async () => {
    mockApi(READS);
    renderRoute("/organizations/2");

    await screen.findByRole("heading", { name: "Lantern Hotels" });
    expect(detail("Website").textContent).toBe("None");
    expect(detail("Industry").textContent).toBe("None");
    expect(within(panel("Contacts")).getByText("No contacts yet.")).toBeTruthy();
    expect(within(panel("Deals")).getByText("No deals yet.")).toBeTruthy();
  });

  it("opens the forms to edit it and add a contact or deal to it", async () => {
    mockApi(READS);
    renderRoute("/organizations/1");
    await screen.findByRole("heading", { name: "Harbor & Pine" });

    await openAndClose("Edit", "Edit organization");
    await openAndClose("Add contact", "Add contact");
    await openAndClose("Add deal", "Add deal");
  });

  it("goes back to Organizations once it's deleted", async () => {
    mockApi({
      ...READS,
      "GET /organizations/1/delete-impact": { contacts: 1, deals: 1 },
      "DELETE /organizations/1": () => ({ status: 204, body: null }),
    });
    renderRoute("/organizations/1");
    await screen.findByRole("heading", { name: "Harbor & Pine" });

    await deleteAndLand("organization", "/organizations", "Organizations");
  });
});

describe("a contact's page", () => {
  it("shows their details and deals", async () => {
    mockApi(READS);
    renderRoute("/contacts/11");

    expect(await screen.findByRole("heading", { name: "Sam Carter" })).toBeTruthy();
    expect(within(detail("Organization")).getByRole("link").getAttribute("href")).toBe("/organizations/1");
    expect(detail("Job title").textContent).toBe("Owner");
    expect(within(detail("Email")).getByRole("link").getAttribute("href")).toBe("mailto:sam@harborpine.example");
    expect(detail("Phone").textContent).toBe("555-0101");
    expect(within(panel("Deals")).getByRole("link", { name: "Annual support" })).toBeTruthy();
    expect(await screen.findByText("Nothing logged yet.")).toBeTruthy();
  });

  it("shows None for what isn't filled in", async () => {
    mockApi(READS);
    renderRoute("/contacts/12");

    await screen.findByRole("heading", { name: "Riley Park" });
    for (const label of ["Organization", "Job title", "Email", "Phone"]) {
      expect(detail(label).textContent).toBe("None");
    }
    expect(within(panel("Deals")).getByText("No deals yet.")).toBeTruthy();
  });

  it("opens the forms to edit them and add a deal with them", async () => {
    mockApi(READS);
    renderRoute("/contacts/11");
    await screen.findByRole("heading", { name: "Sam Carter" });

    await openAndClose("Edit", "Edit contact");
    await openAndClose("Add deal", "Add deal");
  });

  it("goes back to Contacts once they're deleted", async () => {
    mockApi({
      ...READS,
      "GET /contacts/11/delete-impact": { deals: 1, activities: 0 },
      "DELETE /contacts/11": () => ({ status: 204, body: null }),
    });
    renderRoute("/contacts/11");
    await screen.findByRole("heading", { name: "Sam Carter" });

    await deleteAndLand("contact", "/contacts", "Contacts");
  });
});

describe("a deal's page", () => {
  it("shows its figures and links, and says when it's late", async () => {
    mockApi(READS);
    renderRoute("/deals/5");

    expect(await screen.findByRole("heading", { name: "Annual support" })).toBeTruthy();
    expect(screen.getByText("Late")).toBeTruthy();
    expect(detail("Value").textContent).toBe("$36,000");
    expect(detail("Probability").textContent).toBe("40%");
    expect(detail("Expected revenue").textContent).toBe("$14,400");
    expect(detail("Close date").textContent).toBe("Jan 15, 2020");
    expect(within(detail("Organization")).getByRole("link").getAttribute("href")).toBe("/organizations/1");
    expect(within(detail("Main contact")).getByRole("link").getAttribute("href")).toBe("/contacts/11");
  });

  it("leaves out expected revenue once it's closed, and shows None for blank links", async () => {
    mockApi(READS);
    renderRoute("/deals/6");

    await screen.findByRole("heading", { name: "Spring refit" });
    expect(screen.queryByText("Late")).toBeNull();
    expect(within(panel("Details")).queryByText("Expected revenue")).toBeNull();
    expect(detail("Organization").textContent).toBe("None");
    expect(detail("Main contact").textContent).toBe("None");
  });

  it("opens the form to edit it", async () => {
    mockApi(READS);
    renderRoute("/deals/5");
    await screen.findByRole("heading", { name: "Annual support" });

    await openAndClose("Edit", "Edit deal");
  });

  it("goes back to Deals once it's deleted", async () => {
    mockApi({
      ...READS,
      "GET /deals/5/delete-impact": { activities: 0, stage_changes: 0, won: false, value: 36000 },
      "DELETE /deals/5": () => ({ status: 204, body: null }),
    });
    renderRoute("/deals/5");
    await screen.findByRole("heading", { name: "Annual support" });

    await deleteAndLand("deal", "/deals", "Deals");
  });
});

describe("any record's page", () => {
  it.each([
    ["/organizations/99", "organization"],
    ["/contacts/abc", "contact"],
    ["/deals/99", "deal"],
  ])("%s says the %s no longer exists", async (address, word) => {
    mockApi(READS);
    renderRoute(address);
    expect(await screen.findByRole("heading", { name: `This ${word} no longer exists` })).toBeTruthy();
  });

  it.each([
    ["/organizations/1", "Harbor & Pine"],
    ["/contacts/11", "Sam Carter"],
    ["/deals/5", "Annual support"],
  ])("%s says so if it can't load, and can try again", async (address, name) => {
    let broken = true;
    const path = address;
    mockApi({
      ...READS,
      [`GET ${path}`]: () => (broken ? FAILED() : { body: READS[`GET ${path}` as keyof typeof READS] }),
    });
    renderRoute(address);

    await screen.findByRole("button", { name: "Try again" });
    broken = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name })).toBeTruthy();
  });

  it("an unknown address keeps the top bar and links to the Dashboard", async () => {
    mockApi(READS);
    renderRoute("/nowhere");
    expect(await screen.findByRole("heading", { name: "This page no longer exists" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Sections" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Dashboard" }).getAttribute("href")).toBe("/");
  });
});
