# Math Basketball

Bago National High School ADM game for Grade 11–12 General Mathematics. A function question appears above a covered court. Four hoops show the choices. Shoot the hoop with the right value.

Teacher Raymart Valbarez · Roxas City, Philippines.

**Live:** https://raymartvalbarez.github.io/math-basketball/
**Demo (no scores, no try used):** https://raymartvalbarez.github.io/math-basketball/?demo=1
**Projector leaderboard:** https://raymartvalbarez.github.io/math-basketball/leaderboard.html

Scores use a separate MantleDB namespace, `bnhs-mbasket-nov2026`, so they never mix with other Bago NHS games.

## Play

1. Choose Grade, Section, and Name from the class list.
2. Read the function. You have one official try: Levels 1 through 5, 10 shots each.
3. **Drag** the ball back and release, or turn on **Tap aim** and tap a hoop.
4. A correct swish scores. A wrong hoop, a miss, or time running out costs a life. The correct hoop is never highlighted.
5. Each level starts with 3 lives. The run continues to the next level even if the lives run out, so one hard level does not end the try.

`?demo=1`, `?test=1`, and `#demo` play the full game without saving a score and without using the try.

## Levels

| Level | Time | What you practice |
| --- | --- | --- |
| 1 Linear values | 18 s | Evaluate f(x) = ax + b |
| 2 Harder values | 16 s | Quadratics, and f(a + 1) |
| 3 Piecewise | 18 s | Pick the correct branch |
| 4 Find the input | 14 s | Solve f(x) = k, or match a verbal rule to an output |
| 5 Tables & composition | 16 s | Input-output tables, which rule matches a value, f(g(x)) |

Every item is built in `questions.js`, checked a second way before it is shown, and given four different choices with one correct answer. A miss does not reveal that answer. The summary and both leaderboards show points and level only.

## Scoring

Base points are 18, 24, 30, 36, and 42 by level. A shot also adds up to 6 points for time still left when you release. A perfect run is 1800. Totals above 2000 are rejected.

Ties on the leaderboard break by points, then highest level, then earliest timestamp. The top 3 get medals. The projector page refreshes every 18 seconds.

## Run locally

```bash
python3 -m http.server 8741
```

Open http://127.0.0.1:8741/ for a real try, or http://127.0.0.1:8741/?demo=1 to practice. The class list and score upload need a network connection. If a score cannot upload, the phone keeps it and retries when you are back online.

Court, hoop, ball, and player are drawn with CSS and canvas. No outside image files.
