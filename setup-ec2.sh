(
echo "=== 1/7 System packages"
sudo apt-get update -qq
echo iptables-persistent iptables-persistent/autosave_v4 boolean true | sudo debconf-set-selections
echo iptables-persistent iptables-persistent/autosave_v6 boolean true | sudo debconf-set-selections
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq git unzip build-essential iptables-persistent >/dev/null

echo "=== 2/7 Node.js 22"
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] || curl -so- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash >/dev/null
. "$NVM_DIR/nvm.sh"
nvm install 22 >/dev/null && nvm alias default 22 >/dev/null || { echo 'FAILED: installing Node 22'; exit 1; }
node --version

echo "=== 3/7 Code from GitHub"
cd ~
[ -d ITEC-4020-Ai-Project ] || git clone -q https://github.com/nazaninazd/ITEC-4020-Ai-Project.git
cd ITEC-4020-Ai-Project || { echo 'FAILED: could not download the code from GitHub'; exit 1; }
git pull -q
npm install --no-audit --no-fund 2>&1 | grep -v EBADENGINE | tail -1
[ -d node_modules/better-sqlite3 ] || { echo 'FAILED: npm install'; exit 1; }

echo "=== 4/7 MovieLens database"
MOVIES=$(node -e "try{console.log(new (require('better-sqlite3'))('moviematch.db',{readonly:true}).prepare('SELECT COUNT(*) n FROM movies').get().n)}catch{console.log(0)}")
if [ "$MOVIES" != "9742" ]; then
  cd data
  # files.grouplens.org has a broken certificate chain, so -k is needed; the sha256 check below
  # makes sure we still got exactly the right files
  [ -f movies.csv ] && [ -f ratings.csv ] || { curl -skLO https://files.grouplens.org/datasets/movielens/ml-latest-small.zip && unzip -oq ml-latest-small.zip && cp ml-latest-small/movies.csv ml-latest-small/ratings.csv .; }
  printf '5a5f32dd9bb3797b8e728a1b98958789d2b13f294a69fdfbc5727f8a9611aa07  movies.csv\naa289ca83157595d0df6aea1be6a4ded676ddc4385472e8313a8ed9805352646  ratings.csv\n' | sha256sum -c || { echo 'FAILED: MovieLens files are missing or wrong'; exit 1; }
  cd ..
  node import.js || { echo 'FAILED: building the database'; exit 1; }
fi

echo "=== 5/7 Settings (.env)"
if [ ! -f .env ]; then
  read -rsp "Paste your Gemini API key and press Enter (it will not show): " GKEY; echo
  cat > .env <<ENV
PORT=3000
JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
AI_PROVIDER=openai
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
OPENAI_API_KEY=$GKEY
AI_MODEL=gemini-3.5-flash-lite
AI_TEMPERATURE=0
AI_PRICE_INPUT_PER_MTOK=0
AI_PRICE_OUTPUT_PER_MTOK=0
AI_MAX_OUTPUT_TOKENS=4000
AI_TIMEOUT_MS=30000
CANDIDATE_COUNT=80
ENV
  chmod 600 .env
  unset GKEY
fi

echo "=== 6/7 Keep the app running (pm2)"
npm install -g pm2 --no-audit --no-fund >/dev/null 2>&1
pm2 delete moviematch >/dev/null 2>&1 || true
pm2 start server.js --name moviematch >/dev/null || { echo 'FAILED: starting the app'; exit 1; }
pm2 save >/dev/null
sudo env PATH="$PATH" "$(which pm2)" startup systemd -u "$USER" --hp "$HOME" >/dev/null

echo "=== 7/7 Open on port 80"
sudo iptables -t nat -C PREROUTING -p tcp --dport 80 -j REDIRECT --to-port 3000 2>/dev/null \
  || sudo iptables -t nat -A PREROUTING -p tcp --dport 80 -j REDIRECT --to-port 3000
sudo netfilter-persistent save >/dev/null 2>&1

sleep 2
curl -s localhost:3000/api/hello || { echo 'FAILED: the app did not start. Run: pm2 logs moviematch'; exit 1; }; echo
T=$(curl -s -X PUT http://169.254.169.254/latest/api/token -H "X-aws-ec2-metadata-token-ttl-seconds: 60")
IP=$(curl -s -H "X-aws-ec2-metadata-token: $T" http://169.254.169.254/latest/meta-data/public-ipv4)
echo
echo "DONE. Open this in your browser:  http://$IP/"
)
