# L10n Review 0.1.1

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

Review a bilingual text by section. Compare versions and approve a translation when you are ready.

[SKILL.md](skills/l10n-review/SKILL.md) · [Examples](examples/) · [The Unlicense](LICENSE)

## Submit review rounds and confirm tasks

Open **Round tasks** in the sidebar and select **Submit round** to seal your comments and keep reviewing. Ask your assistant to review that round, answer discussion and propose actions. Refresh the panel, edit or combine proposals, select the ones to run and confirm. Ask the assistant to pick up the confirmed tasks. The local server does not run an AI or execute comments.

Use **Submit and stop server** or close the server window. When the service receives the close event, it seals saved comments in user-review/ with a SHA-256 checksum. Your assistant can review and propose tasks offline. Reopen the project to confirm. Closing a browser tab alone leaves the server running. Each start and submission opens a new UTC timestamp file. Discussion only keeps allowTaskExtraction false. A forced stop leaves an unsealed file for manual review. A matching checksum does not prove authorship.

After a restart, verify quarantined comments before restoring them as discussion or adding them to the new round. Unfinished tasks need fresh authorization. Check interrupted work before retrying. This version requires a new project. Import a separate copy of the manuscript and keep existing projects with their original tool.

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
