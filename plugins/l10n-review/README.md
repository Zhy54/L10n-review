# L10n Review 0.1.1 Beta 1

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

Review a bilingual text by section. Compare versions and approve a translation when you are ready.

[SKILL.md](skills/l10n-review/SKILL.md) · [Examples](examples/) · [The Unlicense](LICENSE)

## Start a review

You need Python 3.10 or newer, a modern browser and a writable folder. The Python runtime uses only the standard library. Each ZIP supports all three interfaces and all three ways to start.

1. **Codex desktop** — Import the plugin ZIP where personal plugin uploads are available, enable it and select it in a local conversation. Provide the file path and your request.
2. **Other coding assistants** — Extract the ZIP and point the assistant at `skills/l10n-review/SKILL.md`. Keep the whole folder together. The assistant needs local command and file access.
3. **Without an assistant** — On Windows, drag a file or an existing project onto `Open.cmd`. Double-click it to open the sample. The commands below work from the matching extracted directory.

> Open this English–French manuscript in L10n Review. Make a separate import copy if necessary. Keep the sections and alternatives. Leave approvals to me.

When an assistant sets up a new project it uses the language of your request, with English as the fallback. An explicit choice takes priority. Reopening a project keeps its saved language. To switch manually, use the bottom-left menu in Review or Reading settings in Duet.

~~~sh
python -B -X utf8 skills/l10n-review/scripts/yiyue.py examples/Fieldnotes.tsv --lang en
~~~

The server runs on the local loopback address. Keep the terminal open until saving finishes. Reopen or move the whole `.yiyue` or `.duiye` folder. Keep it private. Previewing a candidate never approves it. Duet exports a Markdown list of approved edits and leaves resource files unchanged.
