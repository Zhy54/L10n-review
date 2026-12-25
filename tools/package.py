"""Build the two desktop packages. Run from any directory with Python 3.10+."""
from pathlib import Path
from hashlib import sha256
import json
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"


def package(name):
    base = ROOT / "plugins" / name
    manifest = json.loads((base / "plugin.json").read_bytes())
    compat = json.loads((base / ".codex-plugin/plugin.json").read_bytes())
    version = manifest["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+(-beta\.\d+)?", version):
        raise ValueError(version)
    for config in (manifest, compat):
        if (config["name"], config["version"], config["license"]) != (name, version, "Unlicense"):
            raise ValueError("Check both manifests")
    names = (ROOT / "tools" / (name + ".files")).read_text("utf-8").splitlines()
    files = {}
    for entry in names:
        path = base / entry
        if not path.resolve().is_relative_to(base.resolve()) or entry != path.relative_to(base).as_posix():
            raise ValueError(entry)
        if any(part.endswith((".yiyue", ".duiye", ".private.json", ".pyc")) for part in path.parts):
            raise ValueError(entry)
        data = path.read_bytes()
        if path.suffix == ".json":
            json.loads(data)
        if path.suffix == ".py":
            compile(data, entry, "exec")
        files[entry] = data
    if files["LICENSE"] != (ROOT / "LICENSE").read_bytes():
        raise ValueError("License mismatch")
    if "skills/" + name + "/SKILL.md" not in files:
        raise ValueError("Missing skill")
    out = DIST / f"{name}-{version}.zip"
    with zipfile.ZipFile(out, "w") as archive:
        for key, data in sorted(files.items()):
            info = zipfile.ZipInfo(key, (2026, 12, 26, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(out) as archive:
        if archive.testzip() or any(archive.read(key) != data for key, data in files.items()):
            raise ValueError(out)
    print(sha256(out.read_bytes()).hexdigest(), out.name, len(files))


if __name__ == "__main__":
    DIST.mkdir(exist_ok=True)
    for plugin in ("l10n-review", "l10n-review-duet"):
        package(plugin)
