# Runs inside the container. /lab is this folder, /dist the built app, /out receives results.
set -e
export HOME=/root XDG_RUNTIME_DIR=/run/lab DENO_NO_PACKAGE_JSON=1
mkdir -p $XDG_RUNTIME_DIR /tmp/art /tmp/zips; chmod 700 $XDG_RUNTIME_DIR; rm -f /out/*
(cd /dist && zip -qr /tmp/zips/app.zip .); (cd /lab/other && zip -qr /tmp/zips/other.zip .)

# Pretend Discord: credentials, an already saved sign-in, pictures, and its picture server's name
D=$HOME/AppData/Local/bridgething-discord-notifications; mkdir -p $D
printf 'CLIENT_ID=1\nCLIENT_SECRET=lab\n' > $D/discord.env
echo '{"access_token":"lab","refresh_token":"lab","expires_in":604800}' > $D/token.json
pic() { ffmpeg -loglevel error -y -f lavfi -i "$2" -frames:v 1 "/tmp/art/$1.png"; }
pic avatar 'color=c=0x2f9e8f:s=128x128'; pic 1001 'color=c=0xf5a742:s=96x96'
pic photo 'testsrc=s=800x600'; pic big 'testsrc=s=1280x960,noise=alls=60:allf=t'; ls -l /tmp/art | tail -n +2
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=cdn.discordapp.com -addext subjectAltName=DNS:cdn.discordapp.com \
  -addext basicConstraints=critical,CA:FALSE -keyout /tmp/key.pem -out /tmp/cert.pem 2>/dev/null
export DENO_CERT=/tmp/cert.pem
echo '127.0.0.1 cdn.discordapp.com' >> /etc/hosts
deno run -A /lab/fake-discord.mjs > /out/fake-discord.log 2>&1 &

chromium --headless=new --no-sandbox --disable-gpu --remote-debugging-port=9222 --window-size=800,480 about:blank > /out/chrome.log 2>&1 &
cd /src; sed 's/\r$//' /lab/lab.rs > desktop/src-tauri/tests/lab.rs
scripts/dev-daemon.sh start 2>&1 | tail -1
cargo test -j 8 -p bridgething-desktop --test lab -- --nocapture > /out/desktop.log 2>&1 &
for i in $(seq 600); do grep -q 'LAB ready\|panicked\|error: could not' /out/desktop.log && break; sleep 1; done
grep 'LAB\|panicked\|^error' -A6 /out/desktop.log | cut -c1-200 | head -20
code=0; timeout 400 deno run -A /lab/drive.mjs || code=$?
cp .dev/dev-daemon.log /out/daemon.log || true
exit $code
