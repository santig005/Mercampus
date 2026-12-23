# Restoring the database

For when data is gone or wrong. Go in order; nothing here deletes anything.

> **Not rehearsed with a real backup yet.** CI restores a database made from the
> seed on every pull request. Nobody has restored a real `backups/` folder. The
> owner has to do that once, into a local database, before this can be trusted.

## 1. Before restoring

1. **Do not touch the damaged database.** Do not seed, migrate or "clean" it.
2. **Is it really the data?** If the site is down but Atlas shows the documents,
   the problem is elsewhere (Vercel, Clerk, a connection string).
3. **Back up what is left**, damaged or not. `npm run backup:db` backs up the
   database in `.env`, which is **dev**. For production:

   ```bash
   node --env-file=.env --env-file=.env.prod-db --import ./scripts/register-alias.mjs ./scripts/backup-db.mjs
   ```

   Read the `source` line it prints: it must name the database you meant.
4. **Choose the backup**: the newest folder in `backups/` from before the
   damage. Everything written after that date will be missing. Folders called
   `imagekit-…` are images, not the database.

## 2. Restore into a new, empty database

Create a file `.env.restore` in the repository (git ignores it) with one line.
The name after the last `/` is a **new** database:

```
RESTORE_MONGO_URI=mongodb://localhost:27017/mercampus_restore
```

Dry run. It checks everything, connects, and writes nothing:

```bash
npm run restore:db -- backups/<folder>
```

Restore:

```bash
npm run restore:db -- backups/<folder> --apply
```

**If the target is Atlas**, use its connection string with the new name in it,
and repeat that name in both commands: `--target-db=mercampus_restore`.
The user in the string needs write access to that database.

It refuses, whatever you pass: the database `mercampus_products`, and any
database that already has a collection. There is no flag to skip either.

## 3. If it refuses or stops

| It says | Do |
|---|---|
| `is not empty` | Use another name in `.env.restore`. |
| `is not localhost` | Check the host it prints. If right, add the flag it shows. |
| `did not finish`, `damaged`, `does not hold` | That backup is incomplete. Use an earlier one. |
| `This is an old backup…` | See below. |
| `PARTIAL copy` | Do not use that database. Fix the cause and restore into another name. |

**Old backups** (no `formatVersion` in `_meta.json`) kept ids and dates as plain
text. The restore turns them back using the app's schemas, and stops at any
field the schemas cannot settle, printing the flag to add. What git history says
about fields and collections the app no longer has:

| Field | It was |
|---|---|
| `_id` of any collection | `objectid` |
| `products.categoryId` | `objectid` |
| `schedules.idDay`, `schedules.startTime`, `schedules.endTime` | `objectid` |
| `favorites.userId`, `favorites.productId` | `objectid` |
| `eventproducts.sellerId`, `eventproducts.productId` | `objectid` |
| `eventproducts.eventTimestamp`, `sellers.extraTime`, any `createdAt` or `updatedAt` | `date` |

For anything else, look the field up (`git log -S<field> -- '*chema*'`) before
answering. Old backups also have no indexes: the ones the app declares today are
created instead. Whole numbers stored as `Double` come back as integers, which
MongoDB compares as equal.

## 4. How to know it worked

1. The last line is `restore: done.` Every collection was counted against
   `_meta.json` and its indexes were checked.
2. Run the app against the copy: in `.env`, set `MONGO_URI` to the restored
   database, then `npm run dev`. Open the listing, a product and a seller. Do
   not edit anything: Clerk and ImageKit are the real ones. **Put `MONGO_URI`
   back afterwards.**

## 5. Putting it in production

The script does not do this, on purpose. Restore into a new database in the
production cluster, check it as above, then change `MONGO_URI` in Vercel's
Production environment to the new name and redeploy. The damaged database stays
where it is.

Two guards know production by its name, and the new database has another one.
Add it to `PRODUCTION_DATABASES` in `scripts/lib/db-restore.mjs` and change
`PRODUCTION_DATABASE` in `scripts/seed-team-accounts.mjs`.

## What this does not cover

- **Images.** Product photos and logos are in ImageKit. `npm run backup:images`
  (`scripts/backup-images.mjs`) saves them; there is no script to put them back.
- **Accounts.** Users sign in through Clerk, which is not in these backups. A
  `clerkId` only works in the Clerk instance it came from.
- **Database users, network rules and settings** in Atlas.
- **A single moment.** Collections are read one after another, so something
  written during the backup may be in one and missing from another.
- **Views**: skipped, and listed as `skipped` in `_meta.json`. The app has none.
- **Expired documents.** MongoDB deletes expired `ratelimits` about a minute
  after a restore. That count dropping later is normal.

Backups are real people's data: keep them out of git, chats and shared folders,
and delete a restored copy when you are done with it.
