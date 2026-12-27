# ProductionPlanning-CBS

Learn how to control a whole factory: a browser simulation for a short lecture on production planning and control. Four groups each run their own copy of the same factory, with the same orders and the same disruptions, so their results can be compared.

## Run a session

1. Each group opens the page on one computer: `#group-1`, `#group-2`, `#group-3` or `#group-4` at the end of the address preselects the group.
2. Play the training shift, then Week 1 (calm), then Week 2 (disruptions). At speed 1× a week takes 20 minutes, at 4× five minutes, plus pauses.
3. At the end of a round each group copies its result code. Paste all codes on the teacher page, `#teacher`.

Progress is saved in the browser of each computer. There is no server and no login, and nothing the groups do is sent anywhere.

## Change the exercise

All orders, routings, times, costs and disruptions are in `model.js`. After a change, run `node test/strategies.js`: it plays every round with simple strategies and prints the results.

The product, times and prices are invented for teaching. The Barlow typeface is included under the SIL Open Font License (`fonts/OFL.txt`).
