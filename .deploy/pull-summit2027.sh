#!/bin/bash
# Install once in a private folder outside public_html. Only static summit2027 files are permitted.
# This script is NOT pulled or executed from GitHub during recurring deployments.
set -Eeuo pipefail
umask 077
export LC_ALL=C
export PATH=/usr/local/bin:/usr/bin:/bin
repo=zeroplusendou-netizen/bni-danjiri
branch=release/summit2027
state="$HOME/.danjiri-deploy/summit2027"
root="$HOME/bni-danjiri.jp/public_html"
target="$root/summit2027"
die(){ printf 'ERROR: %s\n' "$*" >&2; exit 1; }
for cmd in curl sha256sum flock mktemp stat find sort cmp grep sed awk mv chmod; do command -v "$cmd" >/dev/null || die "Missing command: $cmd"; done
[[ -d "$root" && ! -L "$root" && -f "$root/index.html" ]] || die "Expected website root not found"
[[ ! -L "$HOME/.danjiri-deploy" && ! -L "$state" ]] || die "Unsafe state directory"
mkdir -p "$state/backups"
[[ ! -L "$state/backups" ]] || die "Unsafe backup directory"
chmod 700 "$state" "$state/backups"
exec 9>"$state/deploy.lock"
flock -n 9 || exit 0
fetch(){ curl --proto '=https' --tlsv1.2 --fail --silent --show-error --connect-timeout 8 --max-time 30 --max-filesize 8388608 "$1" -o "$2"; }
stage="$(mktemp -d "$state/stage.XXXXXXXX")"
backup=''
installed=0
committed=0
cleanup(){
  local rc=$?
  trap - EXIT
  if (( installed == 1 && committed == 0 )) && [[ -d "$target" && ! -L "$target" ]]; then
    mv -T -- "$target" "$state/backups/failed-$(date -u +%Y%m%dT%H%M%SZ)-$$" || true
  fi
  if [[ -n "$backup" && -d "$backup" && ! -e "$target" && ! -L "$target" ]]; then mv -T -- "$backup" "$target" || true; fi
  [[ -z "${stage:-}" ]] || rm -rf -- "$stage"
  exit "$rc"
}
trap cleanup EXIT
[[ "$(stat -c %d "$stage")" == "$(stat -c %d "$root")" ]] || die "Staging and website are on different filesystems"
fetch "https://api.github.com/repos/$repo/git/ref/heads/$branch" "$stage/ref.json"
sha="$(sed -nE 's/^[[:space:]]*"sha":[[:space:]]*"([a-f0-9]{40})".*/\1/p' "$stage/ref.json")"
[[ "$sha" =~ ^[a-f0-9]{40}$ ]] || die "Malformed release commit"
if [[ -e "$target" || -L "$target" ]]; then
  [[ -d "$target" && ! -L "$target" ]] || die "Unsafe live target"
  [[ -f "$state/active" ]] || die "Existing folder is not managed; refusing overwrite"
  previous="$(head -n 1 "$state/active")"
  [[ "$previous" =~ ^[a-f0-9]{40}$ ]] || die "Invalid active state"
  tail -n +2 "$state/active" > "$stage/previous.sha256"
  (cd "$target" && sha256sum --strict --quiet -c "$stage/previous.sha256") || die "Live files differ from recorded release; refusing overwrite"
  (cd "$target" && find . -mindepth 1 ! -type d ! -type f -print | grep -q .) && die "Unsafe live file type"
  (cd "$target" && find . -type f -printf '%P\n' | sort) > "$stage/live-files"
  awk '{print $2}' "$stage/previous.sha256" | sort > "$stage/previous-files"
  cmp -s "$stage/live-files" "$stage/previous-files" || die "Unmanaged live file detected"
  if [[ "$previous" == "$sha" ]]; then exit 0; fi
elif [[ -f "$state/active" ]]; then die "Recorded live folder missing; manual review required"
fi
base="https://raw.githubusercontent.com/$repo/$sha"
fetch "$base/.deploy/summit2027.sha256" "$stage/manifest"
[[ "$(wc -l < "$stage/manifest")" -ge 5 && "$(wc -l < "$stage/manifest")" -le 100 ]] || die "Unexpected manifest length"
mkdir "$stage/site" "$stage/site/assets"
declare -A seen
total=0
while read -r hash file extra; do
  [[ "$hash" =~ ^[a-f0-9]{64}$ && -z "${extra:-}" ]] || die "Malformed manifest"
  [[ "$file" =~ ^(index\.html|invite\.html|style\.css|script\.js|assets/[A-Za-z0-9_-]+\.(webp|jpg|jpeg|png|avif|gif|svg|ico|woff2))$ ]] || die "File not approved: $file"
  [[ -z "${seen[$file]+yes}" ]] || die "Duplicate file: $file"
  seen[$file]=1
  fetch "$base/summit2027/$file" "$stage/site/$file"
  [[ "$(sha256sum "$stage/site/$file" | awk '{print $1}')" == "$hash" ]] || die "Checksum mismatch: $file"
  size="$(stat -c %s "$stage/site/$file")"
  (( size > 0 && size <= 8388608 )) || die "Invalid asset size"
  total=$((total+size))
  (( total <= 33554432 )) || die "Release exceeds size limit"
done < "$stage/manifest"
for f in index.html style.css script.js assets/hero.webp assets/ogp.jpg; do [[ -n "${seen[$f]+yes}" ]] || die "Required file absent: $f"; done
(cd "$stage/site" && sha256sum --strict --quiet -c "$stage/manifest") || die "Release verification failed"
grep -Fq 'noindex,nofollow' "$stage/site/index.html" || die "Preview indexing rule missing"
# Permit the preview lock or the exact Summit registration endpoint only.
if ! grep -Fxq "<meta http-equiv=\"Content-Security-Policy\" content=\"form-action 'none'\">" "$stage/site/index.html"; then
  grep -Fxq '<meta http-equiv="Content-Security-Policy" content="form-action https://script.google.com/macros/s/AKfycbzF6MuakD9SGPB3W2ihJox_o4teLn2iUi_-YdA9grZR8GPhu7_izJlqHXz-rC_m67EU/exec https://script.googleusercontent.com">' "$stage/site/index.html" || die "Unapproved form action"
  grep -Fxq '      <form id="application-form" action="https://script.google.com/macros/s/AKfycbzF6MuakD9SGPB3W2ihJox_o4teLn2iUi_-YdA9grZR8GPhu7_izJlqHXz-rC_m67EU/exec" method="post">' "$stage/site/index.html" || die "Unapproved registration form"
fi
# The invitation is a static, read-only entrance; no additional form destination is permitted.
if [[ -n "${seen[invite.html]+yes}" ]]; then
  grep -Fq 'noindex,nofollow' "$stage/site/invite.html" || die "Invitation indexing rule missing"
  grep -Fxq "<meta http-equiv=\"Content-Security-Policy\" content=\"form-action 'none'\">" "$stage/site/invite.html" || die "Invitation submission must remain disabled"
  if grep -Eiq '<form([[:space:]>])' "$stage/site/invite.html"; then die "Invitation cannot contain a form"; fi
fi
find "$stage/site" -type d -exec chmod 755 {} +
find "$stage/site" -type f -exec chmod 644 {} +
if [[ -d "$target" ]]; then
  backup="$state/backups/$(date -u +%Y%m%dT%H%M%SZ)-${previous}"
  [[ ! -e "$backup" ]] || die "Backup collision"
  mv -T -- "$target" "$backup"
fi
mv -T -n -- "$stage/site" "$target"
[[ ! -e "$stage/site" && -f "$target/index.html" ]] || die "Publication failed"
installed=1
(cd "$target" && sha256sum --strict --quiet -c "$stage/manifest") || die "Published verification failed"
# Write state only after successful filesystem verification; keep previous generation intact.
{ printf '%s\n' "$sha"; cat "$stage/manifest"; } > "$stage/active.new"
mv -T "$stage/active.new" "$state/active"
committed=1
printf 'SUMMIT2027_DEPLOYED %s\n' "$sha"
