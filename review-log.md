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
