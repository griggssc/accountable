# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong. A value from outside the code, from the user, a model or another service, is checked where it comes in for everything the code then relies on, not only its shape: 2026-02-30 is well formed but isn't a date, and an error can come as text where an object was expected. A value that fails gets the error the spec gives, never a crash or a 500.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches spec.md and plan.md:** the change does what `docs/spec.md` and the change's own `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra.
- **Described by spec.md:** flag any code that `docs/spec.md` doesn't describe.
- **Follows STANDARDS.md:** the change follows the coding standards in `docs/STANDARDS.md`.

Where this policy says spec.md, it means `docs/spec.md` together with the area files in `docs/specs/` that it links to.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
