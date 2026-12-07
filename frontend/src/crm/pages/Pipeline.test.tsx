import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { META, mockApi, renderRoute, user } from "../../test-utils";
import type { Deal } from "../queries";

function deal(id: number, name: string, stage: Deal["stage"], extra: Partial<Deal> = {}): Deal {
  return {
    id,
    name,
    organization_id: 1,
    organization_name: "Harbor & Pine",
    main_contact_id: 11,
    main_contact_name: "Sam Carter",
    stage,
    value: 10000,
    probability: 40,
    expected_revenue: 4000,
    close_date: "2099-06-01",
    position: id,
    ...extra,
  };
}

const DEALS: Deal[] = [
  deal(1, "Annual support", "proposal", { value: 36000, expected_revenue: 14400, close_date: "2020-01-15" }),
  deal(2, "Rooftop bar", "proposal"),
  deal(3, "Spring refit", "won", {
    organization_id: null,
    organization_name: null,
    main_contact_id: null,
    main_contact_name: null,
  }),
];

const READS = { "GET /meta": META, "GET /deals": DEALS, "GET /organizations": [], "GET /contacts": [] };

function column(name: string) {
  return screen.getByRole("region", { name });
}

describe("the pipeline", () => {
  it("shows the open totals, and each stage's deals as cards", async () => {
    mockApi(READS);
    renderRoute("/pipeline");

    expect((await screen.findByTestId("board-value")).textContent).toBe("$46,000");
    expect(screen.getByTestId("board-expected").textContent).toBe("$18,400");

    const proposal = column("Proposal");
    expect(within(proposal).getByTestId("column-count").textContent).toBe("2");
    expect(within(proposal).getByTestId("column-expected").textContent).toBe("Expected $18,400");
    expect(
      within(proposal)
        .getAllByTestId("deal-card")
        .map((card) => card.dataset.deal),
    ).toEqual(["Annual support", "Rooftop bar"]);
    expect(within(column("Won")).queryByTestId("column-expected")).toBeNull();
  });

  it("marks late deals, and shows None for a blank link", async () => {
    mockApi(READS);
    renderRoute("/pipeline");

    const [late, onTime] = within(await screen.findByRole("region", { name: "Proposal" })).getAllByTestId("deal-card");
    expect(late.textContent).toContain("Late");
    expect(onTime.textContent).not.toContain("Late");
    expect(within(column("Won")).getByTestId("deal-card").textContent).toContain("None");
    expect(late.getAttribute("href")).toBe("/deals/1");
  });

  it("adds a deal at a column's stage", async () => {
    mockApi(READS);
    renderRoute("/pipeline");

    await user().click(await screen.findByRole("button", { name: "Add deal to Negotiation" }));
    const form = await screen.findByRole("dialog", { name: "Add deal" });
    expect((within(form).getByLabelText("Stage") as HTMLSelectElement).value).toBe("negotiation");
    expect((within(form).getByLabelText("Probability") as HTMLInputElement).value).toBe("70");
  });

  it("invites the first deal when there are none", async () => {
    mockApi({ ...READS, "GET /deals": [] });
    renderRoute("/pipeline");

    expect(await screen.findByText("No deals yet. Add the first one.")).toBeTruthy();
    expect(screen.getByTestId("board-value").textContent).toBe("$0");
  });

  it("says so if the deals can't load, and can try again", async () => {
    let broken = true;
    mockApi({
      ...READS,
      "GET /deals": () => (broken ? { status: 500, body: { detail: "Something went wrong." } } : { body: DEALS }),
    });
    renderRoute("/pipeline");

    await screen.findByRole("button", { name: "Try again" });
    expect(screen.queryByTestId("board-value")).toBeNull();
    broken = false;
    await user().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("board-value")).toBeTruthy();
  });
});
