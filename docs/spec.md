# Spec: the Accountable MVP

The requirements and design for the MVP described in `docs/intent.md`. It follows `docs/TECH_STACK.md` and the brand skill. The three mockups will settle each screen's layout. This spec sets what each screen shows and how it behaves.

## Concerns

The user answered the questions raised in the first draft on Dec 6, 2026, agreeing with each recommendation, so they are now decisions. The risks remain, for the plan and the build to handle.

### Decisions

1. **Deals with no organization on the pipeline.** Deleting an organization leaves its deals without one. The intent says such a deal must be given one the next time it's edited. Dragging a card counts as a move, not an edit, so a deal with no organization can still be dragged. The edit form won't save until an organization is chosen. Until then the deal says "No organization" in the table, on its card and on its page.
2. **The close date of won and lost deals.** The monthly charts need the date a deal was won. When a deal moves to Won or Lost, its close date becomes today, and the edit form can change it afterwards. A deal moved back to an open stage keeps its close date, so it may show as late until the date is changed.
3. **What a contact's timeline shows.** It shows the activities logged on the contact, plus the activities and stage changes of every deal the contact is the main contact for. Those entries follow the deal: if the deal's main contact changes, they move to the new contact's timeline.
4. **Stage changes are kept as a record.** The "Moved from Proposal to Negotiation" entries can't be edited or deleted. Changing the stage in a deal's edit form adds one, the same as dragging. Adding a deal or reordering cards within a column adds none.
5. **Six stages, five brand colors.** New, Qualified, Proposal and Negotiation take Sea Green, Marigold, Coral and Cerulean, in the brand's order. Won is Midnight and Lost is Sea Mist. Raspberry is kept for what needs attention: late deals, overdue follow-ups and deleting.
6. **White text on Raspberry and Cerulean.** The brand puts white text on both. That gives 3.6:1 and 4.0:1, under the 4.5:1 usually asked of small text. The brand's pairs are kept for buttons and the Late badge, set in semibold. Colored text uses the darker shades listed under Visual design.
7. **The reset command deletes real data.** `npm run seed` replaces everything with the sample data. Someone could run it by mistake, so it asks them to type `yes` first. `npm run seed -- --yes` skips the question.
8. **Smaller choices.** Deal values are whole US dollars. Money shows as $12,500 and dates as Dec 6, 2026. "Today" is the date on the computer running Accountable. Won deals always have a 100% probability and Lost deals 0%.
9. **The brand skill is the only copy of the brand guidelines.** `docs/BRAND.md` held the same text and has been deleted, so the two can't drift apart.

### Risks

1. **First run needs the internet.** After that, Accountable runs offline. The first `npm run dev` downloads the Node and Python packages, plus Python 3.12 if uv doesn't have it yet. The fonts come from npm packages, not from Google Fonts' servers, so they work offline.
2. **Thousands of cards on the board.** Won and Lost show every closed deal, so one column can hold thousands of cards. Each column draws only the cards in view, so drag and drop has to work with lists drawn that way. This is the riskiest part of the build. The performance check in the tests covers it.
3. **The drag-and-drop library.** `@dnd-kit/core` hasn't had a release since December 2024, and its successor `@dnd-kit/react` hasn't reached 1.0 (it's at 0.5.3). The spec uses Atlassian's Pragmatic drag and drop (4.0), which is stable, maintained and built for large boards. It uses the browser's own drag and drop and shows a line where the card will land, without sliding the other cards aside. The build should first prove that the end-to-end tests can drag a card, before the board is built on it.
4. **Screen width.** The six columns and the sidebar need about 1,400 pixels. On a narrower screen the board scrolls sideways.

## Scope

In the MVP: the five sections, the four kinds of record and the sample data in the intent, for one person on their own computer, in light mode, in Chrome on a laptop or desktop.

Not in the MVP: everything the intent's constraints leave out, which is sign-in, several users, dark mode, phones, AI, integrations, other currencies, extra reports, tags, custom fields, editable stages, and import and export.

## Data model

SQLite, through SQLAlchemy Core. Foreign keys are switched on for every connection. Times are stored in UTC and dates as plain dates.

**organizations**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| website | text | optional |
| industry | text | optional, free text |
| notes | text | optional |
| created_at, updated_at | datetime | set by the server |

**contacts**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required, one field for the full name |
| email | text | optional, must look like an email when given |
| phone | text | optional, free text |
| job_title | text | optional |
| organization_id | integer | optional; set to null when the organization is deleted |
| status | text | `lead`, `qualified` or `customer`; starts as `lead` |
| created_at, updated_at | datetime | set by the server |

**deals**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| name | text | required |
| organization_id | integer | required by the forms and the API; null only after its organization is deleted |
| contact_id | integer | the main contact, optional; set to null when the contact is deleted |
| stage | text | `new`, `qualified`, `proposal`, `negotiation`, `won` or `lost` |
| value | integer | required, whole US dollars, 0 or more |
| probability | integer | 0 to 100 |
| close_date | date | required; expected while open, actual once won or lost |
| position | integer | the card's place in its stage's column, 0 at the top |
| created_at, updated_at | datetime | set by the server |

**activities**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| type | text | `note`, `call` or `email` |
| contact_id | integer | the contact it was logged on; deleted with the contact |
| deal_id | integer | the deal it was logged on; deleted with the deal |
| description | text | required |
| occurred_on | date | required, when it happened |
| follow_up_on | date | optional |
| done | boolean | whether the follow-up is done; starts false |
| created_at, updated_at | datetime | set by the server |

Exactly one of `contact_id` and `deal_id` is set.

**stage_changes**

| Column | Type | Notes |
|---|---|---|
| id | integer | primary key |
| deal_id | integer | deleted with the deal |
| from_stage, to_stage | text | stages |
| changed_at | datetime | set by the server |

Indexes on every foreign key, on `activities.follow_up_on` and on `deals (stage, position)`.

## Business rules

### Stages and probability

- The open stages are New, Qualified, Proposal and Negotiation. Won and Lost are closed.
- Each stage's probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%.
- A new deal starts with its stage's probability, which the form fills in and the user can change.
- When a deal's stage changes, its probability becomes the new stage's. On the board this happens on the drop. In the edit form, choosing a stage fills in its probability, which the user can then change before saving.
- A probability set by hand stays until the stage changes.
- A Won deal's probability is always 100% and a Lost deal's always 0%. The form shows the field but doesn't let it be changed.

### Close dates and late deals

- When a deal moves to Won or Lost, its close date becomes today. In the edit form, choosing Won or Lost fills in today, and the user can change it.
- Moving a deal out of Won or Lost leaves the close date as it is.
- A deal is **late** when it's in an open stage and its close date is before today. A late deal shows a Raspberry "Late" badge beside its close date: in the deals table, on its card, on its page and in its organization's list of deals.

### Card order

- Each column lists its deals by `position`, top first.
- Dropping a card at a place in a column puts the deal there, in that stage, and renumbers that column from 0. The place is kept after a refresh and a restart.
- A card dropped on empty space below the last card goes to the bottom of the column.
- A deal added from a column's "Add deal" button, from the deals table or from an organization's page goes to the top of its stage's column. So does a deal whose stage changes in the edit form.

### Stage changes

- Every change of stage, from the board or from the edit form, adds a stage change: "Moved from Proposal to Negotiation".
- It appears in the deal's timeline, in its main contact's timeline and in the dashboard's recent activity.
- It can't be edited or deleted, and it's deleted with its deal.

### Activities, follow-ups and timelines

- An activity is logged on the contact or deal whose page it was logged from, and it stays there. Editing can change everything except which record it's on.
- A deal's timeline shows its activities and its stage changes.
- A contact's timeline shows the activities logged on the contact, plus the activities and stage changes of the deals where the contact is the main contact. Each entry from a deal names the deal and links to it.
- Timelines are newest first, by the activity's date or the stage change's date. Entries on the same day are ordered by when they were added, newest first.
- An activity with a follow-up date that isn't done is an **open follow-up**. It is **overdue** when its date is before today, and **due soon** from today to 7 days after today.
- The dashboard lists every open follow-up that is overdue or due soon. Marking it done, on the dashboard or in any timeline, takes it off the dashboard. A timeline can also mark it not done again.

### Deleting

Deleting always asks first. The question names the record and says what will happen to the records linked to it:

- **Organization:** its contacts and deals are kept, without an organization. Those deals will need an organization the next time they're edited.
- **Contact:** the deals where they're the main contact are kept, without a main contact. The activities logged on the contact are deleted. Activities logged on those deals stay on the deals.
- **Deal:** its activities and stage changes are deleted.
- **Activity:** nothing else changes.

After a record is deleted from its own page, Accountable goes back to that record's list.

### Required fields

- Organizations, contacts and deals need a name.
- A deal also needs an organization, a value and a close date.
- An activity needs its type, description and date.
- An email, when given, must look like one: something, @, a domain with a dot.
- Value is a whole number, 0 or more. Probability is a whole number from 0 to 100.
- Text is trimmed, so a field holding only spaces counts as empty.
- The form checks before saving and shows the reason under each field ("Enter a name", "Choose an organization", "Enter an email like name@company.com"). The API checks the same rules and refuses a record that breaks them, so nothing invalid is saved by any route.

### Figures

- **Open pipeline:** the total value of open deals, and how many there are.
- **Expected revenue:** the sum, over open deals, of value times probability, shown in whole dollars.
- **The last 12 months:** the current month and the 11 before it.
- **Revenue won by month:** the total value of Won deals by the month of their close date, over the last 12 months.
- **Deals won and lost by month:** how many deals were won and lost, by the month of their close date, over the last 12 months.
- **Won this month:** the value and count of deals won with a close date this month.
- **Win rate:** deals won divided by deals won or lost, counting deals closed in the last 12 months.
- **Sales funnel:** for each stage from New to Won, the total value and count of deals that have reached it. A deal has reached its current stage and every stage before it. The funnel counts open deals and deals won in the last 12 months. Lost deals are left out.
- **Recent activity:** the 10 newest entries from all timelines, activities and stage changes together.
- **Board totals:** the open pipeline and expected revenue over every open deal. Each open column shows its own count, total value and expected revenue. Won and Lost show their count and total value.

## API

JSON under `/api`, served by FastAPI, with Pydantic models for every request and response. Dates are ISO strings. Lists return every record with no paging. A request that breaks a rule gets a 422 with a message for each field, and a missing record gets a 404.

| Method and path | What it does |
|---|---|
| `GET /api/organizations` | every organization, with its contact count, open deal count and open pipeline value |
| `POST /api/organizations` | add one |
| `GET /api/organizations/{id}` | one organization, with its contacts and deals |
| `PUT /api/organizations/{id}` | replace its fields |
| `DELETE /api/organizations/{id}` | delete it, unlinking its contacts and deals |
| `GET /api/contacts` | every contact, with organization name, deal count and activity count |
| `POST /api/contacts` | add one |
| `GET /api/contacts/{id}` | one contact, with its organization, its deals and its timeline |
| `PUT /api/contacts/{id}` | replace its fields |
| `DELETE /api/contacts/{id}` | delete it, unlinking its deals and deleting its activities |
| `GET /api/deals` | every deal, with organization name, contact name and activity count |
| `POST /api/deals` | add one, at the top of its column |
| `GET /api/deals/{id}` | one deal, with its organization, main contact and timeline |
| `PUT /api/deals/{id}` | replace its fields; a new stage adds a stage change and puts the deal at the top of its new column |
| `DELETE /api/deals/{id}` | delete it, with its activities and stage changes |
| `POST /api/deals/{id}/move` | body `{stage, index}`: put the deal at that place in that stage's column, applying the stage rules |
| `POST /api/activities` | log one on a contact or a deal |
| `PUT /api/activities/{id}` | replace its fields |
| `PATCH /api/activities/{id}` | body `{done}`: mark the follow-up done or not done |
| `DELETE /api/activities/{id}` | delete it |
| `GET /api/dashboard` | every figure, chart series, follow-up and recent entry the dashboard shows |

The list counts let the delete question name what will happen without another request.

## Screens

### Layout and navigation

- A sidebar on the left holds the wordmark "Accountable" and five links: Dashboard, Organizations, Contacts, Deals and Pipeline, each with an icon. The current one is highlighted.
- Each page has a header with its title and, where it applies, its main button, such as "New contact".
- Pages: `/` (dashboard), `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id` and `/pipeline`.
- Each record page has a link back to its list.
- After any change, every screen that shows the changed data shows the new values without a refresh.
- Designed for screens 1,280 pixels wide and up.

### Tables

The organizations, contacts and deals tables share the same behavior:

- A search box above the table filters the rows as the user types. It matches any text column, ignoring case. A count says "248 contacts", or "12 of 248 contacts" while searching.
- Clicking a column heading sorts by it, ascending, then descending on a second click. An arrow shows the sorted column. Tables start sorted by name.
- Clicking a row opens the record. Each row ends with Edit and Delete buttons, shown as icons with tooltips and accessible names.
- Thousands of rows scroll smoothly with no paging, because only the rows in view are drawn. The heading row stays in place.
- Money, counts and percentages are right-aligned, in JetBrains Mono.
- An empty search result says so: "No contacts match "smith"."

| Table | Columns |
|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open pipeline |
| Contacts | Name, Organization, Job title, Email, Phone, Status |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Close date |

The contacts table has a status filter above it: All, Leads, Qualified and Customers, each with its count. The filter is kept in the address (`/contacts?status=lead`), so a refresh keeps it.

### Forms

- Add and edit open a dialog over the page, titled "New deal" or "Edit deal", for example. Required fields are marked.
- Choosing an organization or contact uses a searchable list, which can find one among thousands by typing.
- Dates use Chrome's date input.
- Save closes the dialog and shows a short message such as "Deal saved". Cancel or Escape closes it without saving.

| Form | Fields |
|---|---|
| Organization | Name, Website, Industry (suggests industries already used), Notes |
| Contact | Name, Email, Phone, Job title, Organization, Status (Lead to start) |
| Deal | Name, Organization, Main contact, Stage, Value (USD), Probability (%), Close date |

The contact list in the deal form shows each contact's organization beside their name. A deal added from an organization's page, or a contact added from one, starts with that organization filled in.

### Dashboard

The landing page. Its content is below; the chosen mockup decides the layout.

- **Header:** "Dashboard" and today's date, in Instrument Serif as the page's accent.
- **Four figures:** Open pipeline (value and number of deals), Expected revenue, Won this month (value and number of deals) and Win rate over the last 12 months. Open pipeline links to the board.
- **Line chart, "Revenue won":** revenue won by month over the last 12 months. Hovering a month shows its value and number of deals.
- **Bar chart, "Deals won and lost":** deals won and lost by month over the last 12 months, side by side in Sea Green and Coral.
- **Pipeline visual, "Sales funnel":** the five stages from New to Won as bars narrowing in order, each in its stage color, labeled with its value and count.
- **Follow-ups:** overdue first, then due in the next 7 days, each sorted by date. Each shows its type, description, the contact or deal it's on (linked), and its date as "3 days overdue", "Due today" or "Due Thu, Dec 10". A checkbox marks it done. When there are none: "No follow-ups due in the next 7 days."
- **Recent activity:** the 10 newest timeline entries, each with its type, text, the record it's on (linked) and its date.

### Organizations

The table, as above. An organization's page shows:

- Its name, industry, website (as a link that opens in a new tab) and notes, with Edit and Delete.
- Its open pipeline and the total won with it, as two figures.
- Its contacts: name, job title, status and email, with a "New contact" button.
- Its deals: name, stage, value and close date, with Late badges, and a "New deal" button.

### Contacts

The table with its status filter, as above. A contact's page shows:

- Their name, status, job title, organization (linked), email (opens the mail app) and phone, with Edit and Delete.
- The deals where they're the main contact.
- Their timeline, with the form to log an activity.

### Deals

The table, as above. Late deals show their badge in the close date cell. A deal's page shows:

- Its name, stage and Late badge, with Edit and Delete.
- Its organization (linked, or "No organization" in Raspberry), main contact (linked), value, probability, expected revenue and close date.
- A row of the six stages with the current one filled in its color, so the deal's progress is clear at a glance. The row only displays the stage. The board and the edit form change it.
- Its timeline, with the form to log an activity.

### Timelines

- Above the entries is a form to log an activity: Note, Call or Email as a three-way toggle, Description, Date (today to start) and an optional Follow-up date, with a "Log activity" button.
- Each activity shows an icon for its type, its date, its description, and its follow-up date with a Done checkbox. An overdue follow-up's date is in Raspberry. A menu on the entry offers Edit, which opens a dialog, and Delete.
- Each stage change shows an arrow icon, its date and "Moved from Proposal to Negotiation", with each stage name in its color.
- On a contact's page, entries from a deal say "on Acme renewal", linked to the deal.
- When there are no entries: "Nothing logged yet."

### Pipeline

- **Header:** "Pipeline", with the open pipeline, the expected revenue and the number of open deals.
- **Six columns** of equal width, at least 180 pixels each, in the order New, Qualified, Proposal, Negotiation, Won, Lost. The board fills the window's height, and each column scrolls on its own.
- **Column header:** the stage name with its color, the number of deals and their total value, plus expected revenue for the open stages. An "Add deal" button opens the deal form with that stage set.
- **Cards** show the deal's name, organization, value and close date, with the Late badge when late and "No organization" when it has none. Clicking a card opens the deal.
- **Dragging:** the card lifts as it's picked up. A line shows where it will land: between two cards, or below the last card. On the drop, the card stays exactly there, and every total on the board changes at once. The change is saved straight away. If saving fails, the card goes back and a message says the move wasn't saved.

## Visual design

The brand skill comes first. This section applies it.

### Type

- **Instrument Sans** for all interface text. Page titles are 28px semibold, panel titles 16px semibold, body text 14px and small labels 12px.
- **Instrument Serif** for the dashboard's date line only.
- **JetBrains Mono** for money, counts, percentages and the dashboard's figures, with figures of equal width so columns of numbers line up.
- All three load from npm packages (`@fontsource-variable/instrument-sans`, `@fontsource/instrument-serif` and `@fontsource-variable/jetbrains-mono`), so they work offline.

### Colors

| Use | Color |
|---|---|
| Page background | `#F0F4F5` |
| Panels and cards | `#FFFFFF` |
| Text | Midnight `#073B4C` |
| Quieter text, on white only | `#517682` |
| Primary button | Sea Green `#06D6A0`, Midnight text |
| Information, focus rings, links | Cerulean `#118AB2` |
| Alerts, Late, overdue, Delete button | Raspberry `#EF476F`, white text |

Colored text on a light background uses these darker shades, each at least 4.5:1 on the page background: Sea Green `#047E5E`, Marigold `#8C6A26`, Coral `#A35C47`, Cerulean `#0F789B`, Raspberry `#C63B5C`.

Pale tints, for chip backgrounds and selected rows: Sea Green `#DAF9F1`, Marigold `#FFF6E3`, Coral `#FEEEE9`, Cerulean `#DBEDF3`, Raspberry `#FDE3E9`, Midnight `#DAE2E4`.

### Stages and statuses

| Stage | Color |
|---|---|
| New | Sea Green |
| Qualified | Marigold |
| Proposal | Coral |
| Negotiation | Cerulean |
| Won | Midnight, with white text |
| Lost | Sea Mist `#CDD8DB`, with Midnight text |

Contact statuses, three side by side: Lead in Coral, Qualified in Marigold, Customer in Sea Green.

A stage or status chip is its pale tint with Midnight text and a dot of the full color. Won is a Midnight chip with white text, and Lost a Sea Mist chip with Midnight text.

### Surfaces and shape

- Panels are white and rounded (12px corners), with no outline and no border on any one edge. Cards are 10px and buttons 8px.
- No line across the top of the page.
- Thin dividers between table rows, inside their panel, are fine.
- A soft shadow only on a card being dragged and on dialogs.
- At most one gradient: a light fill under the revenue line.

### Charts

- Recharts, in the brand's order for series: Sea Green, Marigold, Coral, Cerulean, Raspberry.
- Axis labels in 12px JetBrains Mono in the quieter text color, with horizontal grid lines only, in a pale tint.
- Money on axes is short, such as $40K or $1.2M. Tooltips show it in full.
- Tooltips are white panels with Midnight text.

### Formatting

- Money: US dollars with the sign and thousands separators, such as $12,500, whole dollars. Always with the dollar sign.
- Dates: Dec 6, 2026. On cards, Dec 6 for this year's dates.
- Percentages: 50%.

### Tone

Plain business English. Short labels: "New deal", "Log activity", "Mark done", "Delete deal". Messages say what happened: "Deal saved", "Contact deleted". No exclamation marks, no jargon.

## Architecture

### Layout of the repo

```
package.json            root scripts; frontend/ is an npm workspace
pyproject.toml, uv.lock
backend/                FastAPI app, database, rules, sample data
  tests/                pytest
frontend/               React app
  src/components/ui/    shadcn/ui components, restyled to the brand
e2e/                    Playwright tests
scripts/                small Node scripts the npm scripts call
data/accountable.db     the database, ignored by git
```

### Backend

- FastAPI with routes for each kind of record and the dashboard, and the rules in plain functions that take `today` as an argument, so tests can fix the date.
- The tables are defined once with SQLAlchemy Core and created when missing. A new database is filled with the sample data.
- The database path comes from `ACCOUNTABLE_DB` and is `data/accountable.db` by default. Tests point it at a file of their own.

### Frontend

- React with React Router. TanStack Query fetches data and refreshes every screen that uses it after a change. Moving a card and marking a follow-up done update the screen before the server answers, then undo with a message if it fails.
- In development, Vite serves the app and passes `/api` to the backend.

### Libraries

Popular and maintained. The plan pins the versions.

| Need | Library |
|---|---|
| Styling | Tailwind CSS 4, with the brand colors and fonts as theme values |
| Components (dialog, menu, select, tooltip, toggle) | shadcn/ui on Radix |
| Searchable lists | cmdk, through shadcn/ui's combobox |
| Tables | TanStack Table |
| Drawing only the rows and cards in view | TanStack Virtual |
| Drag and drop | Pragmatic drag and drop |
| Charts | Recharts |
| Forms and checks | React Hook Form with Zod |
| Server data | TanStack Query |
| Dates | date-fns |
| Icons | Lucide |
| Messages | Sonner |
| Running both servers | concurrently |
| Backend | FastAPI, Uvicorn, SQLAlchemy 2, Pydantic 2 with email-validator |
| Sample data | Faker, with a fixed seed |
| Tests | Vitest, pytest with httpx, Playwright Test |

## Sample data

Made relative to the day it's created, from a fixed random seed, so it looks the same each time apart from the dates:

- About 25 organizations across 8 industries, such as software, manufacturing, healthcare, retail, logistics, finance, construction and education, with made-up names.
- About 80 contacts, with most organizations having two to five. Roughly 40% leads, 25% qualified and 35% customers.
- About 70 deals:
  - 25 to 30 open, spread across the four open stages, with close dates over the next few months. 4 of them are late.
  - About 30 won and 10 lost, spread over the past 12 months, with revenue rising over the year so the charts have a shape.
- Each deal has the stage changes that would have brought it to its stage.
- About 250 activities over the past year on contacts and deals. About 5 have overdue follow-ups, about 8 have follow-ups in the next 7 days, some are later, and some are already done.

The same code can make a large data set, 3,000 of each kind of record, for the performance check.

## Running it

- **`npm run dev`** is the one command. On first run it installs what's missing: the Node packages, and Python 3.12 with the backend's packages through uv. It creates the database with the sample data if there isn't one, starts the backend on port 8000 and the app on port 5173, and opens http://localhost:5173 in the default browser. Ctrl+C stops it. `docs/STATUS.md` will explain this in plain words.
- **`npm run seed`** asks the user to type `yes`, then replaces all data with fresh sample data. It works whether or not the app is running. Refreshing the browser shows the new data.
- **`npm test`** runs every test and fails if any fails.

## Testing

`docs/plan.md` will list each test. In outline:

- **Backend (pytest):**
  - Every business rule above.
  - The dashboard's figures, against a small known data set with a fixed date.
  - That the sample data has every status, every stage, late deals, overdue follow-ups and follow-ups due soon.
- **Frontend (Vitest):** formatting, board totals, the late check and the form rules.
- **End to end (Playwright Test, with installed Chrome):**
  - One test for each of success criteria 1 to 6 in the intent, worked through as a salesperson would.
  - Each test starts from fresh sample data, in a database of its own, on ports of its own.
  - Any error in the browser's console fails the test.
- **Performance:** with 3,000 of each record, searching, sorting, opening a record and dragging a card each finish in under a second. The aim is no noticeable wait.
- **By hand:** before the MVP is called done, someone uses every section and action in Chrome and checks each screen by eye, as success criterion 9 asks.

## How the success criteria are met

| Criterion | Where |
|---|---|
| 1. One command, lands on the dashboard with sample data | Running it, Sample data |
| 2. Add, search, sort, edit, delete, keep changes, required fields, reset | Tables, Forms, Required fields, Deleting, Running it |
| 3. Filter by status, linked records on each page | Contacts, Organizations, Deals |
| 4. Drag changes stage and probability, place is kept, totals change, add in a column, late deals | Pipeline, Stages and probability, Card order |
| 5. Timelines, stage changes, follow-ups on the dashboard | Timelines, Activities, follow-ups and timelines, Stage changes |
| 6. Dashboard figures match the data | Figures, Dashboard |
| 7. Sharp, on brand, stunning dashboard with the three charts | Visual design, Dashboard |
| 8. Fast with thousands of records | Tables, Pipeline, Testing |
| 9. Used end to end in a real browser | Testing |
