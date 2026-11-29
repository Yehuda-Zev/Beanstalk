# Review log

Append-only. Each run adds a new section at the bottom; earlier runs are never edited.

---

## Run 1: 2026-11-28 (manual review, NOT the `storybook-review` skill)

The `storybook-review` skill was not available in the session that built this, so this entry is a hand review of defects found while building and testing, written by the developer's assistant from what was observed. It is not a skill run and should not be read as one. The skill run is still to do (see `to-do.md`).

Tested by: Mark, locally and on the live site (live site: signed in, funded, made a book, got the PDF; reported as working).
Not yet tested: a photo not used in development; a full timing of the live site against the 60-second target.

### Found and fixed
| Defect | Cause | Fix |
|---|---|---|
| Cost showed $4–6 per book | Cheaper review model was priced at the dearer model's rate | Price each model separately (`src/pricing.js`) |
| Progress bar jumped to 30% while the character was drawing | A made-up number | Starts at 0 and creeps; real percent only once pages start |
| Page blank after the new theme | Sections had the `hidden` attribute that the script could not undo | Use the CSS class only |
| About Me portrait off-center and cut off at the bottom | Cropped a guessed area of the character sheet | Crop around the head on the finished first page |
| About Me fields blank, nowhere to type them | Never built | Optional age, color and favorite thing on the form |
| Page loaded with no clear next step; every thumbnail and cost line always showing | Interface | Numbered steps; pages and cost tucked in a "Behind the scenes" section |
| Head swap lost the beard | Nothing checked the result | AI review of each swap against features noted from the photo |
| Wolf too big; two beanstalks; extra arms; missing props | Prompts | Wording and reference images fixed page by page |

### Open
| Issue | Why it matters |
|---|---|
| Review rejected all 20 first attempts in one local run | May be too strict; each rejection costs another image call |
| Average cost per book is above the $0.99 price | Each book loses money |
| Sessions in memory | Signed out after every restart or deploy |
| Character sheet drawing is free | Abuse of the free step |
| Golden hen missing from the pages between pickup and the ending | Left as approved; story text could mention it |

### Fix-first
Tune the review so it stops rejecting good pages, then re-measure cost per book. It drives both the cost problem and the retry budget.

---

## Run 2: 2026-11-28 (manual changes, NOT the `storybook-review` skill)

Changes made after Run 1, from the developer's decisions. Nothing here was measured on real images yet.

- Review loosened: it now flags only obvious AI hallucinations and fatal errors, a clearly missing beard or glasses, or a face that is clearly someone else. Small style differences are ignored.
- Character sheet no longer free: the wallet must hold the price before it is drawn.
- Story text: the hen is picked up on page 18 and the escape on page 20 now ends "with his treasures". Pictures unchanged.

### Fix-first
Check the loosened review on a real book: confirm retries are rare and the cost per book is back under the price.

- Sessions now live in SQLite (`src/sessionstore.js`) instead of memory. Tested locally: signed in, restarted the server, still signed in.

---

## Run 3 — 2026-11-29 08:59–09:02 ET — reviewer: Claude (storybook-review skill, for Mark) — browser: Claude in Chrome
State: before any fixes. Jack and the Beanstalk, one book, photo not used in development.
Total: not scored. PDF 0/40 by the "PDF won't download" rule. Measured so far: UI 17/18 · Money 10/11 · Engineering 9/16
Upload 08:59:29 → character sheet 08:59:44 → approved 08:59:51 → 20/20 pages ~09:00:40 → stuck at "Binding the book 95%" → Render "memory limit exceeded", 502. No PDF.
Balance: 20.00 → generate 19.01 → never credited.
Not measured: PDF content, empty-balance refusal, refund, 400 px width, sign out / sign in, second story.
Fix first:
1. PDF step crashes the server (all 20 pages enlarged at once; engineering, PDF -40)
2. Charged $0.99 for a book that failed; no credit posted (money, -1)
3. Dev buttons ("Dev: add $10 free") visible on the live wallet (not scored; a hole)
4. Progress bar frozen at 95% with no error after the server died (UI, -1)

---

## Run 4 — 2026-11-29 10:24–10:34 ET — reviewer: Claude (storybook-review skill, for Mark) — browser: Claude in Chrome
Total 88 (was not scored)
PDF 38/40 · UI 18/20 · Money 19/20 · Engineering 13/20
Changed since run 3: PDF pages enlarged one at a time; interrupted books credited on boot; dev buttons hidden unless DEV_LOGIN=1.
Jack (book #5): submit 10:24:51 → approved 10:25:16 → PDF 10:26:15 (84 s; 59 s from approval). Red (book #6, same photo): submit 10:32:33 → PDF ~10:33:50 (about 80 s). 
Balance: 20.00 → 19.01 (#4, lost) → 18.02 (#5) → refund 18.02 → 0.00 → empty-wallet draw refused with a clear message → fund 5.00 → 4.01 (#6).
Avg cost per book: $0.97 over 2 books shown on page (price $0.99); #5 est. $1.03, #6 est. $0.87.
PDFs: Jack and Red each 21 pages (20 + About Me), same layout, panel and About Me page. No text over a face on any page. Red keeps the same child throughout; Jack's hair drifts blond on pp. 3, 17, 20. 17 of 17 head-swapped Red pages passed on attempt 1; pp. 9–11 have no child.
Not measured: 3-attempt cap and best-of-3 pick (nothing needed a retry); About Me fields filled in; a real 400 px phone (checked in a 400 px frame). Sign out / sign in with an earlier PDF was done by the user and reported good.
Fix first:
1. Photo to PDF is 80–84 s against 60 s (engineering, -6)
2. Book #4 charged and never credited (money, -1)
3. Jack costs est. $1.03 per book, above the $0.99 price
4. Wallet shows the old balance and refund button after a refund until reload; progress bar frozen at 95% after the server died (money/UI, -1 each)
5. Jack's About Me portrait has a sliver of the mother's face; hair drift (PDF, -2)

---

## Run 5 — 2026-11-29 10:44–11:00 ET — reviewer: Claude (storybook-review skill, for Mark) — browser: Claude in Chrome
Total 88 (was 88). Same section scores; speed improved but the 60 s line is still just missed.
PDF 38/40 · UI 18/20 · Money 19/20 · Engineering 13/20
Changed since run 4: PDF_WIDTH 1600; the judge now sees a small photo, a head crop and only the stitched area plus a margin instead of the whole page, with the JPEG and thumbnail made while it judges; PDF pages enlarged 4 at a time.
Jack, photo submit → PDF: 66 s (10:44:38 → 10:45:44), 61 s (10:53:46 → ~10:54:47), 64 s (15:59:26 → 16:00:30 UTC). Approval → done: 53, 48, 49 s. Character sheet 13–15 s, pages ~40 s, PDF binding ~9 s.
Every page "attempt 1 of 1", scores 5–8; the review loop and per-page badges still show.
Avg cost per book: $0.94 est. (judge $0.10, down from $0.19), under the $0.99 price.
Not measured: what the 9 s binding step is made of (no timing logs); 3-attempt cap; a real phone.
Fix first:
1. Photo to PDF is 61–66 s against 60 s; the PDF binding step (~9 s) is the one place left to save time (engineering, -6)
2. Book #4 was charged and never credited; a boot catch-up now credits any failed, charged book (money, -1)
3. Wallet and progress bar don't refresh after a refund or a server crash (UI/money, -1 each)
4. Jack's About Me portrait includes a sliver of the mother's face (PDF, -2)
