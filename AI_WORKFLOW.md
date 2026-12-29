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

**1. It wrote a reservation that could go negative.** The first version read the stock row, checked `available >= quantity` in JavaScript, then wrote the new number. That passes every sequential test and fails the moment two approvals run together, because both reads see the same 5 units. I caught it by writing the concurrency test first: two orders, five units, both approved at once, exactly one must win. It failed. The fix was the single conditional `findOneAndUpdate` with `available >= quantity` in the filter, and the test has stayed green since.

**2. It "solved" idempotency with a unique index on the order id.** That stops a duplicate order being created, but does nothing for a double-clicked approve, which is the case the brief actually describes. The fix was to make the status change itself the lock: `findOneAndUpdate({ _id, status: 'submitted' }, { status: 'approved' })`, and to treat a second call that matches nothing as "already approved" rather than an error.

**3. It put a session on `globalThis` to avoid threading it through a function.** It worked, and it would have broken the moment two requests overlapped. I caught it reading my own diff, not a test. The session is now an argument to every stock primitive, which is also why the code is easy to follow.

**4. Small but expensive: a `ZodError` surfaced as a 500.** Validation failures reached the generic error handler, so the client saw "something went wrong" instead of which field was wrong. Now the error mapper turns a `ZodError` into a 400 with the first field and message.

**5. The free model in my first draft had been retired.** The provider returned 404 for the model name I had written down. I checked the provider's live model list instead of trusting what the model suggested, moved to a free model that exists today, and added a fallback chain plus a clear message on 429 so a demo does not die on a rate limit.

## What I would tell someone copying this

- Write the concurrency test before the concurrency code. It is the only thing that keeps you honest.
- Never let the model choose the shape of the data. Give it the schema every time.
- Keep the rules in one file with comments that explain why, because that is the file you will be asked to explain on a call.
