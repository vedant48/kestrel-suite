# How I used AI on this build

I used AI heavily and still read every line that shipped. This is the honest version: what I used, how I briefed it, and the places it was wrong.

## Tools

- **Antigravity** for most of the code. I keep one workspace open with the repo, and I give it the schema and the rule I want before asking for anything.
- **A chat model (Claude / GPT class)** for planning and for reviewing diffs I did not fully trust. I paste the schema and the failing test output, not the whole repo.
- **Cursor-style inline edits** for small refactors inside a file I already understand.
- Plain `git`, `npm` and the MongoDB shell for everything that is actually true: builds, tests, indexes, data.

## How I planned it

I wrote the data model first, on paper, before any code:

- `stock` has `available` and `reserved` per product per warehouse, because the brief's rules are all about the difference between the two.
- `stockMovements` is append-only, so every number on a screen can be explained by rows.
- `orders` carries its own timeline, so the order page never has to join a log to draw the progress bar.

Then I split the work the way the brief splits it: schema and auth, then the stock engine and its tests, then inventory, then orders, then the assistant, then the brand page. Each slice went on its own branch with its own PR, so I could stop at any point and still have something that builds.

## How I gave the AI context

Three things made the biggest difference:

1. **The rule, in prose, before the code.** The stock prompt was not "build inventory". It was: "approving reserves, dispatching deducts, cancelling releases, stock can never go below zero, two approvals racing for the last units must leave one winner, and a failure halfway must leave nothing behind. Use one conditional update per change and a transaction per order."
2. **The schema as a table.** Column names, types and indexes, pasted every time. Without it the model invented a second source of truth for stock.
3. **A failing test as the brief.** "This test says two approvals both succeeded. Fix the code, not the test."

## Two prompts that did the most work

**The stock primitive prompt** (shortened):

> We store `available` and `reserved` per product per warehouse. Write a `reserveForOrder` that takes a session, an order line and a context, and moves `quantity` from available to reserved in one atomic operation. It must fail with a specific error naming the SKU, the warehouse and how many units are free when there are not enough. It must write a stock movement in the same session. No read-then-write.

**The review prompt:**

> You are reviewing a diff for a multi-tenant app. Look only for: a query that is not scoped to `companyId`, a role check that happens in the UI but not the server, a stock change outside a transaction, and an idempotency hole where a retry could apply twice. Ignore style.

## Where the AI got it wrong, and how I caught it

Everything below has a commit, so you can open it and read the diff. Anything I caught before the first push is not visible that way, because the repository starts from the corrected code, not from the mess that produced it.

**1. An archived filter that was passed down and then never applied (`23e77a7`).** The inventory page took an `archived` option, threaded it through two functions, and then never added it to the Mongo filter. So "Show archived" and the normal list both returned everything, and archived products never disappeared. The query function itself was tested; the wiring between the page and the query was not, which is exactly the seam a model leaves alone. I found it by archiving a product as admin and watching it stay in the list. The fix is two lines, and it is the reason the catalogue rules now have their own test file.

**2. A dashboard link that went to a 404 (`41f8e3e`).** The dashboard's stock movement history pointed at `/inventory/history`, and that page did not exist. Every other link worked, which is why it survived: nobody clicks the one link that is wrong. I found it walking every internal link before recording a demo. The fix was not to hide the link but to build the page it promised: every movement for the company, newest first, paged on the server.

**3. An assistant that answered "order status by status" (`cebc9ac`).** The prompt listed what the assistant can do, and the model copied the phrase "orders by status" straight into a sentence, which reads like a stutter. Worse, asked about revenue next quarter, it offered "revenue by value band for the next quarter", which it cannot answer at all. The model was not wrong about the data, it was wrong about the words, and the words are mine to control. I fixed the catalogue line to read "order counts by status" so the phrase it copies is already a noun phrase, and added a rule to name two or three real capabilities instead of one.

**4. Stock counts reported as rupees (`ca76393`).** The warehouse summary sent `available` and `reserved` with no unit in the field name, so the model formatted a count of units as a rupee figure, ₹66,542 for a warehouse that was holding 66,542 units. The data was right and the answer was wrong, which is the hardest kind to notice. I caught it reading a live answer, not a test. Now the fields say `availableUnits` and `reservedUnits`, and the prompt says stock counts are units, never money, and asks for the per-warehouse breakdown rather than only the total.

**5. A product picker that was a dropdown of every product (`b1dccd3`).** The order form listed the whole catalogue in a native select, which is fine with twelve products and unusable with a hundred and fifty: you scroll, you give up, you type nothing. Nothing was broken, it was just built for the wrong size of data. Replaced with a searchable combobox that filters as you type, so the order form works the same at fifteen hundred products.

One I cannot point at a commit for, because it happened before the first push: the free model I had written down had been retired. The provider returned 404 for the name, and the model itself had suggested that name. I checked the provider's live model list instead, moved to a free model that exists today, and added a fallback chain plus a clear message on 429 so a demo does not die on a rate limit. That chain is in `src/app/api/assistant/route.ts`, so the code shows the result even though there is no diff for the mistake.

Three of the five were found by looking at the running app, not by a test: a filter that silently did nothing, a link nobody clicked, and an answer that was grammatically fine and factually wrong. The tests catch the rules. They do not catch the seams between the page, the query and the model, and that is where I spend my review time now.

## What I would tell someone copying this

- Write the concurrency test before the concurrency code. It is the only thing that keeps you honest.
- Never let the model choose the shape of the data. Give it the schema every time.
- Keep the rules in one file with comments that explain why, because that is the file you will be asked to explain on a call.
