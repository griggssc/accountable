import { Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { NavLink, Outlet } from "react-router";
import { Toaster } from "sonner";

import type { Tool } from "../lib/copilot";
import { formatDate } from "../lib/dates";
import { useToday } from "../lib/useToday";
import { ConnectionMessage } from "./ConnectionMessage";
import { Copilot } from "./Copilot";
import { Icon, type IconName } from "./Icon";
import { ModeButton } from "./ModeButton";

const SECTIONS: { to: string; label: string; icon: IconName }[] = [
  { to: "/", label: "Dashboard", icon: "dashboard" },
  { to: "/organizations", label: "Organizations", icon: "organizations" },
  { to: "/contacts", label: "Contacts", icon: "contacts" },
  { to: "/deals", label: "Deals", icon: "deals" },
  { to: "/pipeline", label: "Pipeline", icon: "pipeline" },
];

/** Each business area brings its own Copilot tools, so the shell is handed them. */
export function Shell({ tools = [] }: { tools?: Tool[] }) {
  const today = useToday();
  const [copilotOpen, setCopilotOpen] = useState(false);
  const copilotButton = useRef<HTMLButtonElement>(null);

  function closeCopilot() {
    setCopilotOpen(false);
    copilotButton.current?.focus();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-5 mt-3 flex h-14 flex-none items-center gap-7 rounded-panel bg-panel pr-[18px] pl-5">
        <div className="text-[19px] leading-6 font-semibold">Accountable</div>
        <nav aria-label="Sections" className="flex gap-0.5">
          {SECTIONS.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex h-9 items-center gap-[7px] rounded-control px-3 font-medium ${
                  isActive ? "bg-sea-green font-semibold text-midnight" : "hover:bg-page"
                }`
              }
            >
              <Icon name={icon} size={17} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <button
            ref={copilotButton}
            type="button"
            aria-expanded={copilotOpen}
            aria-controls="copilot"
            onClick={() => setCopilotOpen(!copilotOpen)}
            className={`flex h-9 items-center gap-[7px] rounded-control px-3 font-medium hover:bg-page ${
              copilotOpen ? "bg-page" : ""
            }`}
          >
            <Sparkles size={17} aria-hidden="true" />
            Copilot
          </button>
          <ModeButton />
          <span className="num text-[13px] text-muted">{formatDate(today)}</span>
        </div>
      </header>
      <ConnectionMessage />
      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
      <Copilot open={copilotOpen} tools={tools} onClose={closeCopilot} />
      <Toaster position="bottom-center" toastOptions={{ className: "font-sans" }} />
    </div>
  );
}
