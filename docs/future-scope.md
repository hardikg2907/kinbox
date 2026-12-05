# Kinbox future scope

Ideas that are not part of v1. Each one waits for a later effort. Add new ideas here as soon as they come up.

## Next, right after v1 ships

- **File import** from Letterboxd, IMDb and Trakt exports. (Pasting a list exists: see [paste import](paste-import.md).)
- **Episode places in a pasted list** (`S2E4`, `till S3`): the line becomes Watching from that Episode. Paste import reads Status only.
- **Splitting pasted lines that name several Titles** ("Name 1 and 2", "all parts", "trilogy", "All <franchise> movies").
- **An import that updates Titles already in the Library**, for example To watch to Watched. Paste import only adds.
- **Undo an earlier import later**, from the account menu. Paste import offers Undo on its result screen only.
- **Short forms in a pasted list** (`ZNMD`, `YJHD`, `FF9`): a small dictionary or the Owner's own past picks. Today they are Not found and picked by hand.
- **Whole sets from one line** (`All Rocky movies`, `Before trilogy`): add every Title of a TMDB collection. Today such a line stays Not found.
- **The same-name rival as a candidate**: when a Series with the same name forces "Check this" on a line under a Movies heading (or the other way round), offer it among the candidates. Today it can be missing from the top 3.
- **Word variants TMDB search misses** (`Mr and Ms Smith` for `Mr. & Mrs. Smith`): a second search with common variants.
- **Skipped lines as rows on the Check step** ("Too long", "Not a title"), so the Owner sees them before adding. Today they are counted on the Paste step and copied with the lines not added.
- **A confirm on Back while adding.** Today only a reload or closing the tab asks; adding carries on either way.

## Later

- **Recommendations and discovery**, including a **voice mode**.
- **Social feeds** and following.
- **Stats dashboards.**
- **Streaming availability** (where a Title streams).
- **Collaboration.** Partner Libraries that two people edit, and blends.
- **"Add to my Library" from a shared List.** A Visitor copies a Title into their own Library, with "recommended by" filled in.
- **Profiles that search engines can find**, as a growth channel.
- **Tags**: short labels such as "comfort" or "with Dad", used as filters.
- **A note on each Title in a List**, such as "watch this one first".
- **Partial watch dates** such as "2019" or "March 2019" (v1 allows an exact date or "date unknown").
- **Other episode orders** for a Series, such as an anime's intended or absolute order (v1 uses the movie database's broadcast order only).
- **Season and episode ratings** (v1 rates the whole Series only). Episode ratings are common in series-first apps; season ratings are rarer. See [rating research](../.scratch/kinbox-v1/research/rating-granularity.md).
- **Episode history for each rewatch** (v1 keeps only the Watches of earlier Runs, not their ticks).
- **A Rating on each Watch** (v1 keeps one Rating per Entry: the Owner's current opinion).
- **A "like" or favourite mark** separate from the Rating. Its value is unclear while the Rating covers it.
- **An episode diary**: a date on each watched Episode that the Owner can see and edit.
- **Accounts, sign-up and password reset by email**: public sign-up, email verification, and self-service password reset links (today a single Owner resets their password with `pnpm user:reset-password`).
- **Stronger abuse limits**: a failed-login limit per account (on top of the per-IP limit), and per-user limits on search and actions so one account cannot exhaust the TMDB quota. Matters once sign-up is public.
- **An installable app** (PWA) for the phone home screen.
- **User wishes from market research.** Items marked "future" in the ranked list in [market voice findings](../.scratch/kinbox-v1/research/market-voice.md#d-wished-for-features-ranked).
