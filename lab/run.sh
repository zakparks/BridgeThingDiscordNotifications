cd /lab && rm -f *.zip && (cd app/dist && zip -qr /lab/app.zip .) && (cd other && zip -qr /lab/other.zip .)
ffmpeg -loglevel error -y -f lavfi -i testsrc=s=200x200 -frames:v 1 /tmp/small.png
ffmpeg -loglevel error -y -f lavfi -i "testsrc=s=800x600,noise=alls=60:allf=t" -frames:v 1 /tmp/large.png; ls -l /tmp/*.png
chromium --headless=new --no-sandbox --disable-gpu --remote-debugging-port=9222 --window-size=800,480 about:blank >/tmp/chrome.log 2>&1 &
cd /src && cp /lab/lab.rs desktop/src-tauri/tests/lab.rs
sed -i 's/\r$//' desktop/src-tauri/tests/lab.rs
scripts/dev-daemon.sh start 2>&1 | tail -3
cargo test -j 8 -p bridgething-desktop --test lab -- --nocapture > /lab/shell.log 2>&1 &
for i in $(seq 600); do grep -q "LAB ready\|panicked\|error: could not" /lab/shell.log && break; sleep 1; done
grep "LAB\|panicked\|^error" -A6 /lab/shell.log | head -40; sleep 6
DENO_NO_PACKAGE_JSON=1 timeout 90 deno run -A /lab/drive.mjs; cp .dev/dev-daemon.log /lab/daemon.log
