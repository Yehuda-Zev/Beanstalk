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

---

## Run 6 — 2026-12-01 17:00–17:13 ET — reviewer: Claude (storybook-review skill, for Mark) — browser: Claude in Chrome
Total 87 (was 88). Money and UI hold; the 60 s line is still missed and the new print flow hurts Engineering's housekeeping lines.
PDF 38/40 · UI 18/20 · Money 20/20 · Engineering 11/20
Photo: an adult woman's portrait the builder had not used before (outside the "photo of a child" assumption, so likeness is judged on that). Not a private window: Chrome's existing profile, signed out first, then signed in by the owner with Google.
Little Red Riding Hood (book 13): submit 17:01:59 → character sheet approved by hand 17:02:33 → PDF link 17:03:24 (84 s; 50 s after approval, per the page).
Jack and the Beanstalk (book 14): submit 17:04:05.5 → sheet shown 17:04:20.7 (15 s) → approved the instant it appeared → PDF link 17:05:11.7 (66 s; 49 s after approval, per the page). Best case is still 6 s over.
Balance: 2.02 → fund 30.00 (owner entered the test card) 32.02 → book 13 31.03 → book 14 30.04 → refund of the $30.00 payment 0.04 → a new book was refused at 0.04 with "Your wallet needs at least $0.99 first. Add funds…". Whole history adds up to 0.04.
Avg cost per book: $0.93 over 15 books, shown next to the $0.99 price; book 13 est. $0.80, book 14 est. $0.94.
PDFs (downloaded from the live site, "cover to cover"): each is 26 pages: front cover, copyright page (publisher Yehuda Zev), story pp. 3–22 (20 pages), "The End", two blank pages, back cover with About Me (name, age, color, favorite thing, portrait). Same layouts and text panels in both. No text over a face on any page of either PDF (checked all 52 pages as contact sheets at 50 dpi, not at 400%). Text is real type (pdftotext reads it; Times fonts), not model lettering. Red keeps one recognisable child throughout; Jack too, with the same headband and vest.
Not measured: the 3-attempt cap and best-of-3 pick (every page passed on attempt 1, shown as "attempt 1 of 1"); a real 400 px phone (the window would not shrink, so I loaded the home, finished-book and wallet pages in 400 px frames and did not run an upload there); sign out/in was checked with the Google account that signed back in, which was not the account that made books 13 and 14 (its older books 1–3 downloaded fine, 200 and %PDF); 400% zoom on text blocks.
Changed since run 5: the downloaded PDF now has the front cover first and the back cover last; the in-page cover/book preview and approve button are gone (ordering approves the PDF); wallet top-ups $5/$10/$30/$50; Lulu sandbox printing (cover spread plus interior, address form, wallet charge, refund on failure); cover, copyright page and name/About Me validation.
Fix first:
1. Photo to PDF is 66 s at best and 84 s with a human pause; the sheet takes 15 s and pages 49–50 s (engineering, -6)
2. The printed order is REJECTED by Lulu on the live site (book 12, job 373475; the earlier local job 373467 was rejected too). `pdffonts` shows the interior's Times fonts are not embedded, which printers refuse; the app also never logs Lulu's reason, so this is a strong guess, not a proven cause (blocks the print hand-in)
3. `to-do.md` was last updated 2026-11-28 and says nothing about the cover, printing or the rejected order; /bible.html sits on "Loading…" on the live site because /api/sheets is dev-only, so the stored bible cannot be seen there (engineering, -1 and -1)
4. Jack's About Me portrait shows a sliver of the mother's face at the right edge of the circle (PDF, -2)
5. The form says the name is optional but refuses to start without it ("Please type the child's name."), and at 400 px the home page scrolls sideways and the address heading is pale (UI, -1 and -1)
