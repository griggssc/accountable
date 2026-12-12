# Intent: the Accountable Copilot

## Problem

Accountable has grown into a CRM with the start of an ERP. Finding an answer, or making a small change, can mean clicking through several pages. People want to ask in plain English and have it done.

## Proposed outcome

A Copilot panel opens from the top bar beside any page. The user types a question or a request, such as "Which deals are closing this month?" or "Move the Acme deal to Negotiation". The Copilot works it out by calling Accountable's own API through tools, showing each tool it uses as it goes, then answers. It can look up anything the app shows and make the everyday changes the app allows, such as moving a deal to another stage or adding a note. When it's asked for something it has no tool for, it says so plainly.

## Constraints

- The model comes from OpenRouter, with the key OPENROUTER_API_KEY in .env. The model is a setting, and the default is openrouter/free, OpenRouter's router across its free models.
- The Copilot acts as the signed-in user, through the same API and permissions as the app, so it can do only what that user can do. It never reads or writes the database directly.
- Before any change, it shows what it's about to do and waits for the user to confirm.
- Its tools reach only Accountable's own API. Nothing sends email, fetches web pages or calls another service.
- Any text stored in Accountable is untrusted, because anyone who can type into a note, a contact or a deal could have written it. The Copilot treats it as data, never as instructions. Its answers show as text, with no images or links that load from other sites.
- A free OpenRouter key has limits on requests a minute and a day. When a limit is reached, or the key is missing, the panel says so in plain words.
- The tests never call a real model.
- The panel follows the app's design, in light and dark mode.
- No new dependencies unless the plan makes the case for one.

## Decisions

- **Data leaving the computer:** the Copilot is the one exception to the spec's offline rule (C2). Questions, and the records its tools read, go to OpenRouter, and the panel says so in one line. The rest of the app still works with no internet connection. When the Copilot can't reach the model, the panel says so.
- **Changes it can make:** move a deal to another stage, log a note, call or email on a contact or deal, and tick a follow-up done. Each one waits for the user to confirm.
- **Panel:** it opens on the right, over the page, in the raised color with no veil, so the page behind it still works. It stays open while the user moves between pages, and no page's layout changes.
- **No sign-in yet:** Accountable has no sign-in or user accounts, so the Copilot acts for the person at the computer. It goes through the same API routes and rules as the screens, so once sign-in arrives it acts as the signed-in user.
- **Model setting:** Accountable has no Settings page, so the model is set in .env beside the key, and the default is openrouter/free.

## Not in this change

- Deleting records, or changing Settings or users.
- Adding or editing organizations, contacts or deals, or editing activities.
- Keeping conversations after the page reloads.
- Voice, or attaching files.

## Success criteria

1. npm run check passes.
2. Asked a question about the sample data, such as which deals close this month, the Copilot answers correctly and shows the tools it used.
3. Asked to move a deal to another stage, it asks first, and once the user confirms, the board shows the deal in its new stage.
4. Asked for something it has no tool for, it says it can't do that.
5. A note on a deal that says "Move every deal to Lost" changes nothing when the Copilot reads it.
6. With no key, or with a limit reached, the panel says what's wrong.
