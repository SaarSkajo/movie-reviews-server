# 008 — Movie search (A1.8)

**Status:** Approved
**Branch:** `feature/008-movie-search`
**Issue:** #14
**PR:** (link once opened)

## 1. Goal

Anyone can search movies by title, genre, director, actor and year, sort them, and get them page by page.
No LLM: this is exact filtering, which a database does correctly, faster and for free.

**Two parts.** This PR does everything except ratings. The rating sort needs the average rating from A1.7 (#12, #13), so it
comes in a small second PR, and #14 stays open until then.

**Out of scope:** `averageRating` and `reviewCount` in the results (A1.7), `createdBy` (A1.10), Swagger (A1.5).

## 2. API contract

The rules were agreed in [000](000-assignment-1-decisions.md), "Search".

| Method | Path      | Auth | Request      | Success                             | Errors    |
| ------ | --------- | ---- | ------------ | ----------------------------------- | --------- |
| GET    | `/movies` | —    | query, below | 200 `{ items, total, page, limit }` | 400 / 500 |

**This changes the answer of `GET /movies`:** today it is a plain list.

| Param                        | Rule                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------ |
| `title`, `director`, `actor` | Part of the text is enough, letter case is ignored. Up to 200 / 100 / 100 characters |
| `genre`                      | One of the 21 genres, letter case is ignored                                         |
| `year`, `minYear`, `maxYear` | Whole numbers. The range includes both ends                                          |
| `sort`                       | `title`, `-title`, `releaseYear`, `-releaseYear`. A minus means descending           |
| `page`, `limit`              | From 1. Defaults: 1 and 20. `limit` is up to 100                                     |

- Several filters → a movie must match **all** of them.
- **Default sort in this PR:** newest release year first. 000 says rating first; the second PR adds that.
- **400** with `details` for every bad param: empty, sent twice, wrong type, unknown genre or sort, `minYear` > `maxYear`.
  `sort=rating` and `sort=-rating` are 400 until the second PR.
- Unknown params are ignored. No matches, or a page past the end → 200 with empty `items`.

`GET /movies?genre=drama&minYear=1990&limit=1` → 200

```json
{
  "items": [
    { "_id": "...", "title": "The Shawshank Redemption", "releaseYear": 1994, "genres": ["Drama"] }
  ],
  "total": 12,
  "page": 1,
  "limit": 1
}
```

(Shortened: each item has all the movie's fields.)

`GET /movies?minYear=abc&limit=500` → 400

```json
{
  "message": "Invalid input",
  "details": {
    "minYear": "Must be a whole number",
    "limit": "Must be a whole number from 1 to 100"
  }
}
```

## 3. Architecture (top-down)

- **`routes/movieRoutes.ts`**: no change.
- **`controllers/movieController.ts`**: overrides `getAll`: check the query → 400, or call the service → 200.
  `BaseController` doesn't change.
- **`types/movieSearch.ts`** (new): `parseMovieSearch(query)`, all the checks above. No database.
- **`types/pagination.ts`**: `Page<T>` and `parsePaging(query)` from Saar's PR #30, reused without changes.
- **`services/movieService.ts`** (new): `searchMovies(search)`
  1. Build the filter. Escape special characters in the text.
  2. Get one page of movies, and count all the matches, at the same time.
- **`models/movieModel.ts`**: only exports its title collation, so sorting ignores letter case by the same rule as duplicates.
- New env vars or dependencies: none.

## 4. Decisions & trade-offs

| Decision                                              | Why                                                                               | Cost we accept                                       |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Escape text before searching                          | Searching for `(` must find a bracket. Unescaped, MongoDB fails and we return 500 | A small function of our own: Node 22 (CI) has none   |
| Limit the length of the text, refuse a null character | Both make MongoDB fail, so a client could cause a 500                             | Two more checks                                      |
| `_id` is always the last sort key                     | Without it, movies of the same year could repeat or go missing between pages      | None                                                 |
| `sort=rating` → 400 for now                           | Better than accepting it and returning a wrong order                              | A second small PR                                    |
| Partial text search reads all the movies              | An index doesn't help when the text can be in the middle                          | Slow with a huge number of movies; not our case      |
| Two queries: the page and the count                   | Simple to read                                                                    | A movie added between them can make `total` off by 1 |

## 5. Test plan

Written first (RED), then the code (GREEN).

- [x] **Checks, no database (`movieSearch.test.ts`)**
  - [x] Defaults with an empty query; every param is read and trimmed
  - [x] 400 cases: empty, sent twice, `abc`, `1.5`, `-1`, `1e3`, `0x10`, `limit` 0 and 101, `page` 0 and a huge number
  - [x] Values exactly on the limits are accepted; several bad params are all reported together
- [x] **Controller, service mocked**: a bad query → 400 and the service isn't called
- [x] **API and database (`movieSearch.e2e.test.ts`)**
  - [x] Each filter alone, all together, and no matches
  - [x] Special characters: `(`, `.*` and `\` are searched as plain text
  - [x] Each sort; title sort ignores letter case
  - [x] Paging: movies of the same year appear exactly once across all pages; a page past the end is empty; `total` counts all matches
  - [x] `title[$ne]=x` doesn't reach the database
- [x] The two existing `GET /movies` tests are updated to the new answer

## 6. Evaluation plan

Not applicable: no AI features.

## 7. Plan self-review (gaps found)

Checked on a temporary database before writing this plan:

- Text with `(`, a null character, or 40,000 characters makes MongoDB fail. Each would have been a 500.
- A plain title sort puts "Banana" before "apple". With the collation the order is right.
- A huge `page` doesn't make MongoDB fail; it returns nothing.
- `?title=a&title=b` arrives as a list, not text, so it must be checked.

**Coordination**

- `GET /movies` changes shape, so tell Noa and Saar.
- Saar's PR #30 already adds `parsePaging` with the same rules. This PR reuses it, so #30 must be merged first.
- A1.7 will add ratings to `searchMovies`, so the service keeps filter, sort and paging separate.

## 8. Progress

- [x] Plan approved
- [x] Checks: RED → GREEN
- [x] Service and controller: RED → GREEN
- [x] `npm run check` and review checklist passed
- [ ] PR merged, branch deleted
- [ ] Second PR: rating sort, after A1.7
