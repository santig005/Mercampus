# How this was built, and what went wrong

Mercampus was started in August 2024. Since 2 September 2026 most of the work
has been done by AI agents: of the 256 non-merge commits from that day to
23 December 2026, 253 name Claude as co-author. This page explains the process
those agents work in, then five times it failed.

## The pipeline

Every task is an entry in [`ROADMAP.md`](../ROADMAP.md) that says what "done"
means. An agent takes one, works on its own branch and opens a pull request into
`agent/develop`. CI runs `quality` (lint, dead code, types, tests, build) and,
in separate jobs, `e2e`, `visual` and `lighthouse`. A person decides when
`agent/develop` moves to `develop`, and when `develop` moves to `main`, which is
production. The rules agents follow are in [`CLAUDE.md`](../CLAUDE.md), in
Spanish.

```mermaid
flowchart TB
  subgraph agents["Agents work here"]
    direction LR
    task["ROADMAP<br/>task"] --> branch["Branch<br/>agent/t-xx"] --> pr["Pull<br/>request"] --> checks{{"Checks<br/>green?"}}
    checks -->|"no"| branch
    checks -->|"yes"| ad["agent/develop"]
  end

  subgraph people["A person decides"]
    direction LR
    promote{{"Promote?"}} --> dev["develop"] --> release{{"Release?"}} --> main["main"] --> prod(["Production"])
  end

  agents ==> people
```

Two limits of that picture:

- GitHub enforces `quality` on `develop` and `main`. On `agent/develop` it is
  only a written rule, and it has been broken: of the 212 pull requests merged
  there by 23 December 2026, 211 had passed `quality`.
  [#212](https://github.com/santig005/Mercampus/pull/212) was merged after it
  had failed.
- The person makes the decision but does not always press the button. Several
  promotions, starting with
  [#315](https://github.com/santig005/Mercampus/pull/315), were merged by an
  agent that had been told to.

## What went wrong

Dates are in Colombian time. "Full entry" links open `ROADMAP.md` at a fixed
commit, because GitHub shows a file that large as plain text, without heading
links.

### 1. A finished rename broke image uploads

- **Believed:** T-11b was done. It renamed six image-service variables so that
  their names no longer started with `NEXT_PUBLIC_`, the prefix that lets a
  value reach the browser. It was merged on 3 September 2026.
- **True:** only the code had changed. The hosting provider still had the old
  names, so in production every product image upload answered 500.
- **Found:** on 13 September, after a promotion to production. A newly approved
  seller could not add a first product. The error message was generic and hid
  the cause. The same promotion started a scheduled job that failed on every
  run, because it needed a secret nobody had created.
- **Came out of it:** a pull request must now list, on its own line, anything
  that has to happen outside the repository. The image code names the missing
  variable in the log, and a test fails if the code and `.env.example` disagree.
  That test cannot see the hosting provider, so it would not have caught this.
- **The record is wrong too:** the entry says the rename reached production on
  13 September. Git shows it in `main` on 5 September
  ([#229](https://github.com/santig005/Mercampus/pull/229)), and GitHub records
  a successful production deployment of that commit. Nothing in the repository
  shows that anyone noticed in the eight days between.

Full entries:
[T-11b](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L428-L487),
[T-113](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L4112-L4199).

### 2. A test passed on a card nobody could read

- **Believed:** T-100 had fixed the colours of the screen a seller sees while
  waiting for approval. A new test confirmed that the card used the class
  `bg-primary`, and `quality` was green.
- **True:** a stylesheet in this project redefines `bg-primary` as near-white.
  The card showed white text on it.
- **Found:** the agent could not start a server, so its pull request said the
  screenshots were missing. A later session took them, and the first one showed
  the problem. The fix was merged 22 minutes after the original, before it
  reached `develop`.
- **Came out of it:** first a rule: for colour, theme or layout, "verified"
  means a real screenshot. That still relied on someone looking. Since
  23 December 2026 the `visual` job compares 28 screenshots of six screens, in
  both themes, with committed images
  ([#427](https://github.com/santig005/Mercampus/pull/427)). In a trial,
  repeating the T-100 mistake on the product page turned it red. The seller
  approval screen itself is not one of the six.

Full entries:
[T-100](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L3613-L3698),
[T-158](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L7483-L7510).
Also: [the screenshots](audits/t-100/README.md),
[how the visual job works](../tests/visual/README.md).

### 3. "There are no users in production"

- **Believed:** `CLAUDE.md` said so. T-12b, which changed how a login is matched
  to a user in the database, relied on it to skip the data migration.
- **True:** the production database held 54 sellers and 79 user documents, none
  with the new field. The follow-up, T-12c, made that field the only way to
  identify someone, so releasing it alone would have stopped every existing
  account from editing anything.
- **Found:** on 3 September 2026, by querying the real database while preparing
  the migration. This was before any of it reached `develop`.
- **Came out of it:** rule 8 in `CLAUDE.md`: before changing the shape of stored
  data, measure the real database, read-only, and write the migration as a
  script that does nothing by default.
- **The correction was also wrong:** it reported that all 11 login accounts
  would migrate cleanly. Two days later it turned out that those 11 belonged to
  a development instance of the login service, and the production instance had
  about 70. Running the script would have written the wrong ids onto real users.
  It now checks which instance it is talking to and, unless told otherwise,
  refuses to write if it is a development one.

Full entries:
[T-12b](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L489-L534),
[T-12e](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L598-L655),
[T-12h](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L5932-L5981).
T-12f, the measurement, has no entry of its own; it is commit
[`5cf6f29`](https://github.com/santig005/Mercampus/commit/5cf6f29).

### 4. The login switch that took the site down

- **Believed:** production was using the login service's development instance, so
  moving it to the production one was a matter of new keys, a new webhook and a
  redeploy.
- **True:** the production instance only works on a domain the project owns. Its
  domain had expired in January 2026 and the team had chosen not to renew it.
- **Found:** by doing it, on 5 September 2026. The site went down. The old keys
  were restored and the site was checked again. The entry does not say how long
  it was down.
- **Came out of it:** a decision, not a rule: stay on the development instance
  until there is a domain. It is still a known gap, listed in the
  [architecture document](architecture/README.md#7-known-gaps).

Full entry, titled "attempted and reverted":
[T-64](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L5983-L6015).

### 5. The file that looked abandoned

- **Believed:** possibly dead code. `apiToken.js` was older than the backlog, and
  the project's owner no longer remembered whether anything used it.
- **True:** three operations depended on it: editing a product, deleting a
  product and editing a seller. It was the only thing telling the server who was
  asking.
- **Found:** on 13 September 2026, by searching for its callers and then reading
  `git log`, which showed why it had been written. Nothing broke, because the
  question came before the deletion.
- **Came out of it:** rule 9 in `CLAUDE.md`: question old code and write down the
  answer, but do not delete on suspicion. The file was deleted the next day,
  once those three operations had another way to identify the user.

Full entries:
[T-111](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L4044-L4110),
[T-112b](https://github.com/santig005/Mercampus/blob/9764cc5c310c799a07fad29e283ec259837f64f0/ROADMAP.md#L5039-L5108).
