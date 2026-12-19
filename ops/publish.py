"""Package a reviewed build. --deploy activates it on a preconfigured Tencent host."""
import argparse
import base64
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile
import time

ROOT = Path(__file__).resolve().parents[1]
BASE = "/opt/silver-access-city"
SITE = "silver.northpoleforce.top"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def package():
    if git("status", "--porcelain"):
        raise SystemExit("Commit reviewed changes before packaging.")
    rev = git("rev-parse", "--short=12", "HEAD")
    if not re.fullmatch("[0-9a-f]{12}", rev):
        raise SystemExit("Invalid release ID")
    required = [
        "dist/client/index.html", "dist/server/server/src/index.js",
        "package.json", "package-lock.json", "ops/activate.sh",
        "ops/silver-access-city.service", f"ops/{SITE}.conf",
    ]
    for path in required:
        if not (ROOT / path).is_file():
            raise SystemExit(f"Missing {path}, run npm run verify:all first.")
    files = {ROOT / p for p in required}
    for build in ("dist/client", "dist/server"):
        files.update(p for p in (ROOT / build).rglob("*") if p.is_file())
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode="w", format=tarfile.GNU_FORMAT) as tar:
        for file in sorted(files):
            path = file.relative_to(ROOT)
            if (file.resolve() != file or any(part.startswith(".") for part in path.parts)
                    or file.suffix not in {".js", ".css", ".html", ".svg", ".json", ".sh", ".conf", ".service"}):
                raise SystemExit(f"Unapproved build artifact: {path}")
            contents = file.read_bytes()
            info = tarfile.TarInfo(str(path))
            info.mode = 0o755 if file.suffix == ".sh" else 0o644
            info.size = len(contents)
            tar.addfile(info, io.BytesIO(contents))
    raw = gzip.compress(data.getvalue(), mtime=0)
    digest = hashlib.sha256(raw).hexdigest()
    out = ROOT / "artifacts" / f"silver-runtime-{rev}.tar.gz"
    out.parent.mkdir(exist_ok=True)
    out.write_bytes(raw)
    out.with_suffix(".gz.sha256").write_text(f"{digest}  {out.name}\n")
    print("Runtime bundle", out.name, len(raw), digest, flush=True)
    return rev, raw, digest


class Tat:
    def __init__(self):
        self.region = os.environ.get("SILVER_TENCENT_REGION", "")
        self.instance = os.environ.get("SILVER_TENCENT_INSTANCE", "")
        if not re.fullmatch(r"[a-z]+-[a-z0-9-]+", self.region) or not re.fullmatch(
            r"(lhins|ins)-[a-z0-9]+", self.instance
        ):
            raise SystemExit("Set SILVER_TENCENT_REGION and SILVER_TENCENT_INSTANCE.")

    def invoke(self, action, *args):
        proc = subprocess.run(
            ["tccli", "tat", action, "--region", self.region, *args],
            text=True, capture_output=True, timeout=60,
        )
        if proc.returncode:
            raise SystemExit(f"tccli {action} failed. Check the selected region and TAT permissions.")
        result = json.loads(proc.stdout)
        if result.get("Error"):
            raise SystemExit(f"{action} failed: {result['Error']['Code']}")
        return result

    def run(self, script, timeout=180):
        code = "#!/bin/bash\nset -euo pipefail\n" + script
        invocation = self.invoke(
            "RunCommand", "--Content", base64.b64encode(code.encode()).decode(),
            "--InstanceIds", json.dumps([self.instance]), "--CommandName", "silvercity-release",
            "--Timeout", str(timeout), "--SaveCommand", "false",
        )["InvocationId"]
        deadline = time.monotonic() + timeout + 30
        while time.monotonic() < deadline:
            time.sleep(1)
            result = self.invoke(
                "DescribeInvocationTasks", "--Filters",
                json.dumps([{"Name": "invocation-id", "Values": [invocation]}]), "--HideOutput", "false",
            )
            tasks = result["InvocationTaskSet"]
            if not tasks or tasks[0]["TaskStatus"] in {"PENDING", "RUNNING", "DELIVERING", "NOT_READY", "INITIALIZING"}:
                continue
            task = tasks[0]
            report = task.get("TaskResult") or {}
            if report.get("ExitCode") != 0 or task["TaskStatus"] != "SUCCESS":
                raise SystemExit(f"TAT command failed. Check task {invocation} and the active revision.")
            return base64.b64decode(report.get("Output") or "").decode(errors="replace")
        raise SystemExit(f"TAT task {invocation} has not completed. Check its status before retrying.")


def deploy(rev, data, digest):
    tat = Tat()
    release = f"{BASE}/releases/{rev}"
    staging = f"{BASE}/.transfer-{rev}"
    # This path is deliberately limited to maintaining an already provisioned site.
    tat.run(f"""
test -L {BASE}/current
test -r /etc/silver-access-city/runtime.env
test -L /etc/nginx/sites-enabled/{SITE}
test -d /etc/letsencrypt/live/{SITE}
test ! -e {release}
test ! -e {staging}
id silvercity >/dev/null
install -d -m 0700 -o root -g root {staging}
""")
    step = 24576
    parts = []
    for index in range(0, len(data), step):
        part = f"{staging}/{index // step:04d}.bin"
        parts.append(part)
        block = data[index:index + step]
        encoded = base64.b64encode(block).decode()
        tat.run(f"printf '%s' '{encoded}' | base64 -d > {part}\ntest $(stat -c '%s' {part}) -eq {len(block)}")
        print("Transferred", min(index + step, len(data)), "/", len(data), flush=True)
    tat.run(f"""
cd {staging}
cat {' '.join(parts)} > bundle.tar.gz
printf '%s  bundle.tar.gz\\n' '{digest}' | sha256sum -c -
mkdir {release}
tar xzf bundle.tar.gz --no-same-owner -C {release}
rm -f {' '.join(parts)} bundle.tar.gz
cd {release}
rmdir {staging}
test ! -e .env
tmp=$(mktemp -d /tmp/silver-npm.XXXXXXXX)
trap 'chown -R root:root {release}; rm -rf "$tmp"' EXIT
chown silvercity:silvercity . "$tmp"
runuser -u silvercity -- env HOME="$tmp" npm_config_update_notifier=false /usr/local/bin/npm ci --omit=dev --ignore-scripts --no-audit --no-fund --fetch-retries=2
""", timeout=360)
    tat.run(f"""
cd {release}
bash ops/activate.sh {rev}
systemctl is-active silver-access-city.service nginx
test "$(readlink -f {BASE}/current)" = {release}
""")
    print("Activated", rev, flush=True)
    subprocess.run(["node", "ops/smoke.mjs", f"https://{SITE}/", rev], cwd=ROOT, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deploy", action="store_true", help="Send and activate on the configured server")
    args = parser.parse_args()
    if git("status", "--porcelain"):
        raise SystemExit("A clean working tree is required.")
    subprocess.run(["npm", "run", "verify:all"], cwd=ROOT, check=True)
    bundle = package()
    if args.deploy:
        deploy(*bundle)
