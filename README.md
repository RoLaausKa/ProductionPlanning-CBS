# ProductionPlanning-CBS

Published at https://planning.roberts-campus.de (GitHub Pages; the file `CNAME` holds the address).

Learn how to control a whole factory: the web page for a five-hour workshop on production planning and control. Students do five short exercises on their own, then up to six groups run the same small factory over three rounds and compare their results.

## Pages

| Address | For |
|---|---|
| `#home` | sign-in with workshop code and nickname, overview |
| `#exercise-1` to `#exercise-5` | individual exercises |
| `#challenge` | groups: found or join a group, control desk, recap, leaderboard |
| `#host` | projector: progress, clock, leaderboard. Needs the host password |

The host starts the challenge once. After that the clock runs by itself: 4 minutes planning, 12 minutes running, 4 minutes recap, three times. One laptop per group is the control desk, the others watch and can take over. Weeks that are not finished in time are played to the end automatically.

If a group has no connection, it can still finish its week. The result is sent when the WiFi is back, or the host enters the group's result code by hand under "Manage names and results".

## Storage

Without settings in `config.js` the page runs as a demo: everything stays in one browser. For the workshop it needs a database:

1. Create a Supabase project in the region Frankfurt.
2. Run `backend/supabase.sql` in the SQL editor.
3. Run `select workshop.create_session('CODE', 'host password');` with your own code and password. Never put the password into this repository.
4. Enter the project address and the publishable key in `config.js`. Both may be public.
5. After the workshop delete all names and results: `delete from workshop.session;`

Free Supabase projects are paused after about a week without use, so open the page the day before. Only nicknames are stored, no real names.

To use another server, offer the same five functions there (see `backend/demo.js` for their rules) and change `call` in `store.js`.

## Change the content

Product, routings, times, costs, orders, disruptions and the length of the phases are in `model.js`, the numbers of exercises 1, 3 and 5 in `exercises.js`, the drawings in `art/`. The logos `art/logo-cbs.png` and `art/logo-kit.png` come unchanged from the school's PowerPoint template; the rights belong to the Carl Benz School and the KIT. The product, times and prices are invented for teaching.

## Tests

    node test/strategies.js           plays every week with simple strategies
    node test/backend.js              storage rules (with PGDATABASE set: against Postgres)
    node test/server.js 8080          local server, workshop code TEST, host password test-password
    node test/exercises.e2e.js        all exercises in a browser (needs playwright)
    node test/challenge.e2e.js        six groups and the host (see the note in the file)
