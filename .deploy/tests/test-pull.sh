#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")/../.." && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
export HOME="$temp/home" FIXTURE="$temp/fixture"
mkdir -p "$HOME/bni-danjiri.jp/public_html" "$FIXTURE/.deploy" "$temp/bin"
root="$HOME/bni-danjiri.jp/public_html"
printf 'existing homepage' > "$root/index.html"
cp -a "$here/summit2027" "$FIXTURE/summit2027"
cp "$here/.deploy/summit2027.sha256" "$FIXTURE/.deploy/"
cat > "$temp/bin/curl" <<'MOCK'
#!/bin/bash
set -eu
url="" out=""
while (($#)); do
  case "$1" in
    https://*) url="$1"; shift ;;
    -o) out="$2"; shift 2 ;;
    *) shift ;;
  esac
done
if [[ "$url" == https://api.github.com/* ]]; then
  printf '{\n "object": {\n "sha": "%s"\n }\n}\n' "$(cat "$FIXTURE/sha")" > "$out"
else
  part="${url#*bni-danjiri/}"; part="${part#*/}"
  cp "$FIXTURE/$part" "$out"
fi
MOCK
chmod +x "$temp/bin/curl"
sed "s|export PATH=/usr/local/bin:/usr/bin:/bin|export PATH=$temp/bin:/usr/local/bin:/usr/bin:/bin|" "$here/.deploy/pull-summit2027.sh" > "$temp/pull.sh"
printf '%040d\n' 1 > "$FIXTURE/sha"
bash "$temp/pull.sh"
test "$(cat "$root/index.html")" = 'existing homepage'
test -f "$root/summit2027/index.html"
cmp "$FIXTURE/summit2027/index.html" "$root/summit2027/index.html"
bash "$temp/pull.sh"
echo 'PASS first publish and same-version no-op'
printf '\n/* revision two */\n' >> "$FIXTURE/summit2027/style.css"
(cd "$FIXTURE/summit2027"; find . -type f -printf '%P\0' | sort -z | xargs -0 sha256sum) > "$FIXTURE/.deploy/summit2027.sha256"
printf '%040d\n' 2 > "$FIXTURE/sha"
bash "$temp/pull.sh"
cmp "$FIXTURE/summit2027/style.css" "$root/summit2027/style.css"
test "$(find "$HOME/.danjiri-deploy/summit2027/backups" -mindepth 1 -maxdepth 1 -type d | wc -l)" -eq 1
echo 'PASS update and backup'
printf 'foreign data' > "$root/summit2027/unmanaged.txt"
if bash "$temp/pull.sh"; then echo 'FAILED unmanaged guard'; exit 1; fi
rm "$root/summit2027/unmanaged.txt"
echo 'PASS unmanaged file protection'
printf '%040d\n' 3 > "$FIXTURE/sha"
printf 'tampered' >> "$FIXTURE/summit2027/style.css"
if bash "$temp/pull.sh"; then echo 'FAILED checksum guard'; exit 1; fi
grep -Fq 'revision two' "$root/summit2027/style.css"
test "$(cat "$root/index.html")" = 'existing homepage'
echo 'PASS checksum rejection and untouched public root'
(cd "$FIXTURE/summit2027"; find . -type f -printf '%P\0' | sort -z | xargs -0 sha256sum) > "$FIXTURE/.deploy/summit2027.sha256"
printf '%064d  ../index.html\n' 0 >> "$FIXTURE/.deploy/summit2027.sha256"
if bash "$temp/pull.sh"; then echo 'FAILED path traversal guard'; exit 1; fi
echo 'PASS path traversal blocked'

# A correctly checksummed but unauthorized form target must not publish.
cp "$root/summit2027/index.html" "$FIXTURE/summit2027/index.html"
sed -i 's|https://script.google.com/macros/s/[^/"]*/exec|https://example.invalid/submit|g' "$FIXTURE/summit2027/index.html"
(cd "$FIXTURE/summit2027"; find . -type f -printf '%P\0' | sort -z | xargs -0 sha256sum) > "$FIXTURE/.deploy/summit2027.sha256"
printf '%040d\n' 4 > "$FIXTURE/sha"
if bash "$temp/pull.sh"; then echo 'FAILED unauthorized form guard'; exit 1; fi
echo 'PASS unauthorized form blocked'
# Confirm the locked preview can also be safely deployed, for rollback.
sed -i "s|<meta http-equiv=\"Content-Security-Policy\".*|<meta http-equiv=\"Content-Security-Policy\" content=\"form-action 'none'\">|" "$FIXTURE/summit2027/index.html"
sed -i 's|<form id="application-form" action=".*" method="post">|<form id="application-form">|' "$FIXTURE/summit2027/index.html"
(cd "$FIXTURE/summit2027"; find . -type f -printf '%P\0' | sort -z | xargs -0 sha256sum) > "$FIXTURE/.deploy/summit2027.sha256"
printf '%040d\n' 5 > "$FIXTURE/sha"
bash "$temp/pull.sh"
echo 'PASS locked preview rollback'
# Invite page can never introduce a form or relax its form-action lock.
cp "$root/summit2027/invite.html" "$FIXTURE/summit2027/invite.html"
printf '\n<form action="https://example.invalid/submit"></form>\n' >> "$FIXTURE/summit2027/invite.html"
(cd "$FIXTURE/summit2027"; find . -type f -printf '%P\0' | sort -z | xargs -0 sha256sum) > "$FIXTURE/.deploy/summit2027.sha256"
printf '%040d\n' 6 > "$FIXTURE/sha"
if bash "$temp/pull.sh"; then echo 'FAILED invitation form guard'; exit 1; fi
echo 'PASS invitation form blocked'
