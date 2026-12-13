import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryDefaults } from "../App";
import { mockApi, user } from "../test-utils";
import { Shell } from "./Shell";

const SECTIONS = ["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 9, 31, 12, 0) });
});

afterEach(() => {
  vi.useRealTimers();
});

/** The shell around a page per section, opened at one address. */
function openAt(path: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: queryDefaults })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/" element={<p>The dashboard page</p>} />
            <Route path="/organizations" element={<p>The organizations page</p>} />
            <Route path="/contacts" element={<p>The contacts page</p>} />
            <Route path="/deals" element={<p>The deals page</p>} />
            <Route path="/deals/:id" element={<p>One deal's page</p>} />
            <Route path="/pipeline" element={<p>The pipeline page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function sections() {
  return within(screen.getByRole("navigation", { name: "Sections" }));
}

function currentSections() {
  return sections()
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);
}

describe("the top bar", () => {
  it("links to the five sections, in order", () => {
    openAt("/");
    const links = sections().getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(SECTIONS);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/",
      "/organizations",
      "/contacts",
      "/deals",
      "/pipeline",
    ]);
  });

  it("shows the app's name and today's date", () => {
    openAt("/");
    expect(screen.getByText("Accountable")).toBeTruthy();
    expect(screen.getByText("Oct 31, 2026")).toBeTruthy();
  });

  it("marks the Dashboard as the section you're in on the Dashboard only", () => {
    openAt("/");
    expect(currentSections()).toEqual(["Dashboard"]);
  });

  it("marks a record's section while one of its records is open", () => {
    openAt("/deals/7");
    expect(currentSections()).toEqual(["Deals"]);
    expect(screen.getByRole("main").textContent).toBe("One deal's page");
  });

  it.each(["/", "/organizations", "/contacts", "/deals", "/pipeline", "/deals/7"])(
    "has the mode button just before the date at %s",
    (path) => {
      openAt(path);
      const bar = within(screen.getByRole("banner"));
      const modeButton = bar.getByRole("button", { name: "Switch to dark mode" });
      expect(modeButton.nextElementSibling?.textContent).toBe("Oct 31, 2026");
      expect(modeButton.nextElementSibling?.nextElementSibling).toBeNull();
    },
  );

  it("opens a section from the top bar, and keeps the bar there", async () => {
    openAt("/");
    expect(screen.getByRole("main").textContent).toBe("The dashboard page");

    await user().click(sections().getByRole("link", { name: "Pipeline" }));

    expect(screen.getByRole("main").textContent).toBe("The pipeline page");
    expect(currentSections()).toEqual(["Pipeline"]);
  });
});

describe("the Copilot", () => {
  const bar = () => within(screen.getByRole("banner"));
  const copilotButton = () => bar().getByRole("button", { name: "Copilot" });
  const panel = () => screen.queryByRole("dialog", { name: "Copilot" });

  it.each(["/", "/organizations", "/contacts", "/deals", "/pipeline", "/deals/7"])(
    "has its button just before the mode button at %s",
    (path) => {
      openAt(path);
      expect(copilotButton().nextElementSibling).toBe(bar().getByRole("button", { name: "Switch to dark mode" }));
    },
  );

  it("opens and closes from its button, which says whether it's open", async () => {
    openAt("/");
    expect(panel()).toBeNull();
    expect(copilotButton().getAttribute("aria-expanded")).toBe("false");

    await user().click(copilotButton());
    expect(panel()).toBeTruthy();
    expect(copilotButton().getAttribute("aria-expanded")).toBe("true");

    await user().click(copilotButton());
    expect(panel()).toBeNull();
    expect(copilotButton().getAttribute("aria-expanded")).toBe("false");
  });

  it("closes on Escape inside it, and puts focus back on its button", async () => {
    openAt("/");
    await user().click(copilotButton());
    await user().keyboard("{Escape}");
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(copilotButton());
  });

  it("closes on Escape with focus on the page behind it", async () => {
    openAt("/");
    await user().click(copilotButton());
    await user().click(screen.getByText("The dashboard page"));
    expect(panel()).toBeTruthy();

    await user().keyboard("{Escape}");
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(copilotButton());
  });

  it("stays open when another layer has already taken the Escape", async () => {
    // Radix dialogs and pickers, and the board's keyboard drag, mark the Escape they use this way.
    const otherLayer = (event: KeyboardEvent) => event.key === "Escape" && event.preventDefault();
    document.addEventListener("keydown", otherLayer, { capture: true });
    openAt("/");
    await user().click(copilotButton());

    await user().keyboard("{Escape}");
    document.removeEventListener("keydown", otherLayer, { capture: true });
    expect(panel()).toBeTruthy();
  });

  it("closes from its Close button, and puts focus back on its button", async () => {
    openAt("/");
    await user().click(copilotButton());
    await user().click(screen.getByRole("button", { name: "Close Copilot" }));
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(copilotButton());
  });

  it("keeps the conversation after a change of page, and after closing and opening again", async () => {
    mockApi({ "POST /copilot": { message: { content: "Two deals.", tool_calls: null } } });
    openAt("/");
    await user().click(copilotButton());
    await user().type(screen.getByRole("textbox", { name: "Ask a question" }), "How many deals?{Enter}");
    expect(await screen.findByText("Two deals.")).toBeTruthy();

    await user().click(sections().getByRole("link", { name: "Pipeline" }));
    expect(screen.getByRole("main").textContent).toBe("The pipeline page");
    expect(within(panel()!).getByText("Two deals.")).toBeTruthy();

    await user().click(copilotButton());
    await user().click(copilotButton());
    expect(within(panel()!).getByText("How many deals?")).toBeTruthy();
    expect(within(panel()!).getByText("Two deals.")).toBeTruthy();
  });
});
