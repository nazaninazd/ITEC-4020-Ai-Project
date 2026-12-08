# Zara's part: AI recommendations + evaluation (version 2)

Copy these files into the project, keeping the same folders, then run `npm install`.

## Changed since version 1
- services/recommender.js
  - Title check is now exact: "Heat" no longer matches "Heathers", "Alien" no longer matches "Aliens",
    "Toy Story 2" no longer matches "Toy Story". Accents are ignored ("Leon" matches "Léon"), and
    alternate names in brackets still count ("Se7en" matches "Seven (a.k.a. Se7en)").
  - Clear error if the model runs out of output tokens before finishing its answer.
  - Movies on the user's watchlist are kept out of their recommendations.
- services/aiClient.js: output-token limit raised from 1500 to 4000 (newer models need room to think
  before they answer; you only pay for tokens actually used).
- repositories/recommendationRepository.js: reads the user's watchlist so it can be excluded.
- routes/recommendations.js: passes the watchlist to the recommender and the fallback.
- eval/runEval.js
  - Sends each test user's ratings newest first, exactly like the website does.
  - Real hallucinations are listed first among the wrong-answer examples.
- .env.example: AI_MAX_OUTPUT_TOKENS=4000
- .gitignore: also ignores the downloaded MovieLens zip and folder in data/
- package.json: states that Node 22 or newer is needed ("engines")
- README.md: describes the watchlist rule and the title check

## All files in this package
New: repositories/recommendationRepository.js, services/aiClient.js, services/recommender.js,
routes/recommendations.js, routes/evaluation.js, eval/buildTestSet.js, eval/runEval.js,
eval/testset.json, public/recommendations.html, public/js/recommendations.js, public/evaluation.html,
public/js/evaluation.js, public/css/ai.css, .env.example
Changed: server.js, package.json, package-lock.json, README.md, .gitignore,
public/index.html, public/my-ratings.html, public/watchlist.html (nav links)
