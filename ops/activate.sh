#!/usr/bin/env bash
# Run as root after verifying and unpacking a release into releases/<commit>.
set -euo pipefail
base=/opt/silver-access-city
site=silver.northpoleforce.top
unit=silver-access-city.service
rev=${1:?pass the commit id}
[[ $rev =~ ^[a-f0-9]{7,40}$ ]] || exit 2
release="$base/releases/$rev"
cd "$release"
test -f dist/client/index.html
test -f dist/server/server/src/index.js
test -d node_modules/express
test -r /etc/silver-access-city/runtime.env
test -e "/etc/letsencrypt/live/$site/fullchain.pem"
test -L "/etc/nginx/sites-enabled/$site"
test "$(readlink -f "/etc/nginx/sites-enabled/$site")" = "/etc/nginx/sites-available/$site"
test "$(stat -c '%U' "$release")" = root
exec 9>"$base/deploy.lock"
flock -n 9
previous="$(readlink -f "$base/current" || true)"
backup="$(mktemp -d "$base/backup-$rev.XXXXXX")"
vhost="/etc/nginx/sites-available/$site"
service="/etc/systemd/system/$unit"
cp -p "$vhost" "$backup/vhost"
if [[ -f $service ]]; then cp -p "$service" "$backup/service"; fi
point_at() {
    ln -s "$1" "$backup/next"
    mv -Tf "$backup/next" "$base/current"
}
rollback() {
    trap - ERR
    echo "Activation failed, restoring the previous release." >&2
    set +e
    cp -p "$backup/vhost" "$vhost"
    if [[ -f "$backup/service" && -d "$previous" && "$previous" == "$base/releases/"* ]]; then
        cp -p "$backup/service" "$service"
        point_at "$previous"
        systemctl daemon-reload
        systemctl restart "$unit"
    else
        systemctl disable --now "$unit"
        if [[ "$(readlink "$base/current")" == "$release" ]]; then unlink "$base/current"; fi
    fi
    nginx -t && systemctl reload nginx
    exit 1
}
printf '%s\n' "$rev" > dist/server/REVISION
chmod 0644 dist/server/REVISION
trap rollback ERR
install -m 644 "ops/$unit" "$service"
systemctl daemon-reload
point_at "$release"
systemctl enable "$unit"
systemctl restart "$unit"
health="$(curl --retry 6 --retry-delay 1 --retry-connrefused --max-time 4 -fsS http://127.0.0.1:3127/api/health)"
grep -F '"liveAmapConfigured":true' <<< "$health"
grep -F "\"revision\":\"$rev\"" <<< "$health" >/dev/null
curl -fsS http://127.0.0.1:3127/ | grep -q '银龄'
if ! cmp -s "ops/$site.conf" "$vhost"; then
    install -m 644 "ops/$site.conf" "$vhost"
    nginx -t
    systemctl reload nginx
fi
curl --retry 5 --retry-all-errors --retry-delay 1 --max-time 6 --resolve "$site:443:127.0.0.1" -fsS "https://$site/api/health" | grep -F '"status":"ok"'
trap - ERR
printf 'Active release %s, previous %s\n' "$rev" "$previous"
