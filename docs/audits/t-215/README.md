# T-215: the contact bar, reporting from a pop-up, and the laptop layout

Findings 8 (second half), 9 and 10 of [T-209](../t-209/README.md). Left is before
(`84e8343`), right is after.

## Height of the contact bar

| Screen | Product page | Product pop-up | Store page | Store pop-up | Now, all four |
| --- | --- | --- | --- | --- | --- |
| Phone, 390x844 | 236px, 28% | 172px, 20% | 192px, 23% | 136px, 16% | **73px, 9%** |
| Phone on its side, 844x390 | 236px, 61% | 172px, 44% | 192px, 49% | 136px, 35% | **73px, 19%** |
| 768x1024 | 236px, 23% | 172px, 17% | 192px, 19% | 136px, 13% | **73px, 7%** |
| 1280x800 | 236px, 30% | 172px, 22% | 192px, 24% | 136px, 17% | **73px, 9%** |
| 1440x900 | 236px, 26% | 172px, 19% | 192px, 21% | 136px, 15% | **73px, 8%** |
| 200% zoom, 640x450 | 236px, 52% | 172px, 38% | 192px, 43% | 136px, 30% | **73px, 16%** |

With an iPhone's safe area emulated (34px) it is 85px, and 73px on its side (21px).
The app does not ask for `viewport-fit=cover` today, so that area is 0 for now.

## Product and store

![On a phone; the second row is scrolled to the end](detail-phone.webp)
![A phone on its side, and a laptop at 200% zoom](detail-short-screens.webp)
![At 768px](detail-tablet.webp)
![At 1280 and 1440px](detail-laptop.webp)

## Lists

On a phone the lists are identical, byte for byte, in both themes.

![At 1280, 1440 and 768px](lists.webp)
![At 390px](lists-phone.webp)

## The mouse over a card, and the report over a pop-up

![Hover and report, light and dark](report-and-hover.webp)

## How it was looked at

The real components in a production build, with Clerk and the database replaced
by stand-ins and invented data. 200% zoom is a 1280x900 window at half its CSS
size. The drawings are the visual suite's own; real photos were not available.
