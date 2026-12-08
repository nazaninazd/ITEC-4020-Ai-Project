# Putting MovieMatch on GitHub and AWS EC2

## Part 1: Put this code on GitHub

Commit history is part of the mark, so each member should commit their own files from their own account.
Run these on the computer that has this folder (one person sets it up, then each member commits their part).

```
cd moviematch-integrated
git init
git remote add origin https://github.com/celeste1-ops/moviematch.git
git fetch origin
git checkout -b integration
```

Suggested commits (each person runs `git add` + `git commit` for their own part; the commit author is whoever is logged in to git on that computer):

| Who | `git add ...` | Message |
|---|---|---|
| Suning | `import.js check.js repositories/movieRepository.js routes/movies.js data/PUT_CSV_FILES_HERE.txt README.md` | Movie data and movie routes |
| Ishrat | `middleware/ repositories/userRepository.js routes/auth.js routes/ratings.js routes/watchlist.js public/login.html public/register.html public/my-ratings.html public/watchlist.html public/index.html public/js/auth.js public/js/main.js public/js/my-ratings.js public/js/watchlist.js public/css/style.css public/css/auth.css` | Login, ratings and watchlist |
| Zara | `repositories/recommendationRepository.js services/ routes/recommendations.js routes/evaluation.js eval/ public/recommendations.html public/evaluation.html public/js/recommendations.js public/js/evaluation.js public/js/chart.umd.js public/css/ai.css ZARA_CHANGES.md` | AI recommendations and evaluation |
| Anyone | `server.js package.json package-lock.json .gitignore .env.example DEPLOY_AWS.md` | Connect all parts |

Then:
```
git status          # .env, users.db, moviematch.db and node_modules must NOT be listed
git push -u origin integration
```
Open a pull request on GitHub from `integration` into `main` and merge it.

Never commit `.env` (API key), `users.db` (users' emails and password hashes) or `node_modules`. `.gitignore` already blocks them; check `git status` before every commit.

## Part 2: Run it on AWS EC2 (free tier)

### 1. Billing alarm first
AWS console → Billing → Budgets → Create budget → "Zero spend budget". You get an email if anything costs money.

### 2. Launch the server
EC2 → Launch instance:
- Name: `moviematch`
- Image: **Ubuntu Server 24.04 LTS** (free tier eligible)
- Type: **t2.micro** or **t3.micro** (free tier eligible)
- Key pair: create one, download the `.pem` file
- Network settings → allow **SSH (22)** from "My IP", and **HTTP (80)** from "Anywhere"

### 3. Connect
EC2 → your instance → Connect → "EC2 Instance Connect" → Connect (opens a terminal in the browser).

### 4. Install Node 22 and the app
```
sudo apt update && sudo apt install -y git unzip build-essential
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc
nvm install 22

git clone https://github.com/celeste1-ops/moviematch.git
cd moviematch
npm install
```
(If the code is still on the `integration` branch: `git checkout integration` before `npm install`.)

### 5. Build the movie database
```
cd data
curl -O https://files.grouplens.org/datasets/movielens/ml-latest-small.zip
unzip ml-latest-small.zip
cp ml-latest-small/movies.csv ml-latest-small/ratings.csv .
cd ..
node import.js
node check.js        # should print Movies: 9742, Ratings: 100836
```

### 6. Create `.env` on the server
```
nano .env
```
Paste (with your own key; generate the secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`):
```
PORT=3000
JWT_SECRET=<long random text>
AI_PROVIDER=openai
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
OPENAI_API_KEY=<your Gemini key>
AI_MODEL=gemini-3.5-flash-lite
AI_TEMPERATURE=0
AI_PRICE_INPUT_PER_MTOK=0
AI_PRICE_OUTPUT_PER_MTOK=0
AI_MAX_OUTPUT_TOKENS=4000
AI_TIMEOUT_MS=30000
CANDIDATE_COUNT=80
```
Save: Ctrl+O, Enter, Ctrl+X. Then `chmod 600 .env`.

The evaluation results (`eval/results.json`) come from GitHub, so the Evaluation page works without running the evaluation again.

### 7. Keep it running (pm2) and serve it on port 80
```
npm install -g pm2
pm2 start server.js --name moviematch
pm2 save
pm2 startup          # run the command it prints, so the app starts again after a reboot

# send web traffic on port 80 to the app on port 3000
sudo iptables -t nat -A PREROUTING -p tcp --dport 80 -j REDIRECT --to-port 3000
sudo apt install -y iptables-persistent     # answer "Yes" to save the rule
```

### 8. Test
- Open `http://<your instance's Public IPv4 address>/` in a private browser window, and on a phone.
- `http://<ip>/api/hello` should show `{"message":"MovieMatch server is running"}`.
- Register, rate 3 movies, open Recommendations, open Evaluation.

Logs: `pm2 logs moviematch`. After changing code: `git pull && pm2 restart moviematch`.

### 9. After the presentation
EC2 → Instances → select → Instance state → **Terminate** (so it never costs anything). Record a 2-minute demo video first if you need it for the submission.
