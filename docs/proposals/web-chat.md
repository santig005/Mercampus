# Web chat between buyers and sellers (T-41)

**Status: waiting for the owner's decision.** Written 2026-12-23. A small working
prototype comes with it, switched off.

**Recommendation: do not launch a chat now. Keep WhatsApp and record each contact
(route A, T-144).** Return to the prototype (route B) once a seller can be
notified with Mercampus closed (T-43). Until then a chat would lose sales that
WhatsApp does not.

## What a chat changes

| Better | Worse |
|---|---|
| The seller's phone number need not be public | **A seller with Mercampus closed does not find out.** WhatsApp rings; a web page does not. For food sold between classes, a late reply is a lost sale |
| The product stays attached to the conversation | One more inbox to check, for sellers who already live in WhatsApp |
| We learn which products bring contacts (route A gives this too) | Buyers must sign in; today they need no account |
| Reports could carry evidence | We become keepers of private conversations: abuse, deletion requests, leaks |

## Three routes

| | A. WhatsApp, recorded | B. In-app chat, polling (prototype) | C. In-app chat, hosted realtime |
|---|---|---|---|
| **Student sees** | The same button, with a structured message (product, quantity, place) | A thread per product and a "Mensajes" list | Same as B, but instant, with "typing…" possible |
| **Seller finds out** | WhatsApp notification, as today | Only with Mercampus open: up to 5 s in a thread, 15 s in the list. Otherwise not at all, until T-43 | Same as B. Realtime reaches open pages; a closed one still needs push |
| **Cost** | One small write per contact | No new service. 720 requests per hour per open thread, 240 per open list | A new account and bill. **Prices not checked** (see below) |
| **On Vercel** | Nothing special | Fits: every request is short. Load grows with open tabs, not with messages | The provider holds the connections; our functions only publish |
| **Effort** | Small: one PR | Medium: the prototype, plus the launch list | Large: B, plus access tokens per conversation and handling outages |
| **Main risk** | We still do not see whether it became a sale | Unanswered messages | Paying for speed when the problem is notification |

B in numbers: 20 people with a thread open 10 minutes a day is 2,400 requests a
day, about 72,000 a month, each making five database reads.
Hidden tabs stop asking.

**Not checked.** This session's network blocked every outside page, so there are
no prices or limits here for Vercel, Ably, Pusher or MongoDB Atlas, nothing on web push
support on iPhone, and no reading of the law. Check before choosing B or C:
[Vercel limits](https://vercel.com/docs/limits),
[Ably pricing](https://ably.com/pricing),
[Pusher pricing](https://pusher.com/channels/pricing/).

## Keeping private conversations

Route A stores no conversation. B and C do, and these need an answer first:

- **Who can read them.** In the prototype, only the two participants; not even an
  admin through the app. Whoever holds the database password still can, and
  backups contain the text. Proposal: an admin sees a conversation only when a
  participant reports it, and that access is logged.
- **Retention.** The prototype keeps everything. Proposal: delete 90 days after
  the last message, automatically.
- **Deletion.** Deleting an account must delete or anonymise its messages.
  Neither that (T-156) nor a privacy notice exists in the repo today.
- **Reporting and blocking.** Neither is built. Both are required to launch: the
  existing report dialog covers products and sellers, not messages.
- **Minors.** Some first-year students are under 18 and we never ask for age. A
  private channel between strangers is where that matters most. Colombia's
  Ley 1581 covers personal data; someone qualified should confirm what it asks.
- **Spam.** The prototype allows 10 conversation starts an hour and 20 messages a
  minute per person, and shows links as plain text. It does not detect
  the same text sent to many sellers.

## The prototype

Off unless the server has `CHAT_ENABLED=true`; otherwise `/antojos/messages` and
`/api/chat` answer 404 and no collection is created. Sample data below.

![List: both themes, empty, loading, error](web-chat/conversation-list.png)
![Thread: buyer in both themes, seller, first message, loading](web-chat/thread.png)
![Sending: failed, too many, too long, offline, in progress](web-chat/send-states.png)

**Entry point: a mock-up, not in the code.** A secondary button below WhatsApp in
`ProductPage` and `ProductModal`, linking to `/antojos/messages?product=<id>`,
plus "Mensajes" with the unread mark in the sidebar.

![Entry point mock-up](web-chat/entry-point.png)

## What a real launch still needs

1. Notification with the app closed (T-43), tested on real Android and iPhone.
2. Reporting, blocking, and what happens to the chats of a rejected seller.
3. Retention, account deletion (T-156) and a published privacy notice.
4. The entry points, and an unread mark outside the messages page.
5. Protection against double sends: if a reply is lost after the message was
   saved, "Reintentar" sends it twice.
6. Messages older than the last 50, and conversations beyond the 50 most recent.
7. A limit on reads and read marks (only writes are limited), slower polling
   when idle, and a load measurement.
8. English URLs (`/en/...`), `robots.txt`, and a signed-in browser test with the
   chat on.
9. A pilot with a few sellers, measuring time to first reply.

## Decisions only you can take

1. **Route A now, and B only after T-43?** (recommended)
2. If B: may we store private messages at all, for how long, and who may read a
   reported one?
3. If B: does WhatsApp stay as the main button? (recommended: yes)
4. If B: is Mercampus for adults only, and do we ask?
5. If C: is there a monthly budget?
6. This pull request: keep it as a draft for later, or close it?
