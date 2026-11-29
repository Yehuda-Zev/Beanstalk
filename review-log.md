
---

## Run 3 — 2026-11-29 — reviewer: Claude (storybook-review skill, for Mark) — browser: Claude in Chrome
Total 88 (first skill run; Runs 1–2 were manual and unscored)
PDF 38/40 · UI 18/20 · Money 19/20 · Engineering 13/20
Run A (Jack, book #4): photo 08:59:29 → approved 08:59:51 → 20/20 pages ~09:00:40 → froze at "Binding the book 95%"; Render "memory limit exceeded", 502, no PDF. Charged $0.99, never credited.
Run B (Jack, book #5, after fixes): photo submit 10:24:51 → approved 10:25:16 → PDF 10:26:15 (84 s from submit, 59 s from approval).
Run C (Red, book #6, same photo): submit 10:32:33 → approved 10:33:01 → PDF ~10:33:50 (about 80 s from submit, about 50 s from approval). 17 of 17 head-swapped pages passed on attempt 1 (scores 6–8); pp. 9–11 have no child in them and show no badge.
Balance: 0.00 → fund 20.00 → #4 19.01 (lost) → #5 18.02 → refund 18.02 → 0.00 → empty-wallet draw refused with a clear message → fund 5.00 → #6 4.01.
Avg cost per book: $0.97 shown on page over 2 books (price $0.99); #5 est. $1.03, #6 est. $0.87.
PDFs: Jack and Red each 21 pages (20 + About Me), same page size, same text panel, same About Me layout. No text over a face on any page of either. Red keeps the same child throughout; Jack's hair drifts from ginger to blond on pp. 3, 17, 20.
Not measured: the 3-attempt cap and best-of-3 pick (every page passed on attempt 1); About Me name/age/colour/thing fields filled in (none were entered); a real 400 px phone (checked in a 400 px frame, upload not run through). Sign out / sign in with an earlier PDF was done by the user and reported good.
Changed since run 2: PDF pages enlarged one at a time (memory crash); interrupted books credited on boot; dev buttons hidden unless DEV_LOGIN=1; Render PDF_WIDTH changed.
Fix first:
1. Photo to PDF is 80–84 s against a 60 s target; the character-sheet step (about 20 s) plus about 50 s of pages and PDF all count (engineering, -6)
2. Book #4 was charged $0.99 and never credited; the boot fix only covers books still running, so credit #4 by hand and make every failed-and-charged book get its credit (money, -1)
3. Cost per book on Jack (est. $1.03) is above the $0.99 price, so that story loses money (not scored)
4. Wallet screen shows the old balance and refund button after a refund until reload; the progress bar sat at 95% with no error after the server died (money/UI, -1 each)
5. Jack's About Me portrait includes a sliver of the mother's face, and his hair drifts blond on pp. 3, 17, 20 (PDF, -2)
Also: data.zip (85 MB dev database) is committed; the PDF uses unembedded standard fonts; history times are UTC with no label.
