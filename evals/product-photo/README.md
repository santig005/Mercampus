# Can a photo fill in the product form?

The idea to test (T-51): a seller uploads a photo, and a model proposes the name and the
category. Before calling any model, this measures how good the answers with **no** model are,
and whether the exam itself can be trusted.

```bash
npm run eval:photo
```

It needs the network, for the photos, and no key. It takes about ten seconds and writes
[`baselines.json`](baselines.json). It is not part of `npm run verify`, which has to stay free
and give the same answer every time.

## The exam

[`dataset.json`](dataset.json) is a snapshot of the public food catalogue on 2026-12-31: 88
products of 22 sellers. Each has the photo, and the name and categories its seller wrote. Those
are the right answers. Nobody labelled anything for this.

It has no seller names, phone numbers or descriptions. A seller is a number, because which
photos share a seller matters and who it is does not.

## Results with no model

| Method | Looks at | Category right | 95% interval | Average by category | Name |
| --- | --- | --- | --- | --- | --- |
| Always the most common one | nothing | 48% | 20 to 70% | 15% | 25% |
| Most similar colours, **same seller allowed** | photo | 56% | 38 to 70% | 46% | 27% |
| Most similar colours | photo | 26% | 11 to 40% | 22% | 8% |
| The category's word is in the name | typed name | 49% | 22 to 71% | 16% | - |
| Learnt from the other names | typed name | 61% | 37 to 80% | 20% | - |

The last two do not look at the photo. They say how far the form could go with only the name
that the seller already types.

## What it says

**The way of splitting the data changes the conclusion.** Comparing colours seems to beat the
simplest answer, 56% to 48%. But each seller takes every photo on the same table, with the same
light and label, so the method was recognising the seller and not the food. With sellers it has
never seen it gets 26%, worse than not looking at the photo. A new seller is exactly who would
use this, so every other method here learns only from other sellers.

**48% is not a good answer, it is the share of cookies.** Averaged by category, always saying
"Galletas" gets 15%. A model has to be read in both columns.

**The exam is small, and that has a price.** The intervals draw whole sellers, because photos of
one seller are not independent. They are about 45 points wide. This can tell a useful model from
these methods; it cannot say which of two good models is better by a few points. For that, compare
the two photo by photo, or collect more sellers.

## How answers are scored

- **Category:** right if it is any of the categories the seller chose.
- **Name:** the words both names share (F1), without accents, small words or plurals. "Galleta"
  for "Galleta de Oreo" is 67%. A good name in other words scores low, so read this as a
  comparison between methods and not as a mark.
- **Description:** not scored. There is no right one to compare with, and a number would pretend
  otherwise. It needs a person, or a judge that has been checked against one.

## Limits

- Some photos have the product's name printed on them. A model that reads will do well there for
  a reason that does not carry over to other photos.
- Some categories have one to four photos: their own percentages mean very little.
- The answers are what the sellers chose, and they disagree: a brownie is "Repostería" for all of
  them, but some cookies are also "Repostería", "Dulces" or "Snacks".
- A photo disappears when its seller deletes the product. The run says which ones are missing.
- The rules were written after looking at the catalogue. None was adjusted after seeing its score.

## Next: the models

A 512 px photo is 361 tokens. With a short prompt and a small answer, one run over the 88 photos
is estimated at 0.03 USD with Claude Haiku 5.5, 0.60 with Claude Sonnet 5.6 and 1.20 with
Claude Opus 5.6 (prices of December 2026; 800 tokens in and 500 out for each photo, a guess until
it is measured). A model is one more entry in `METHODS`, and its report has to add what each
photo really cost and took.
