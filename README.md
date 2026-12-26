# L10n Review

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

Read a translation in context, compare alternatives and leave a decision on the exact wording you want to keep. Both tools run locally in a browser. You can ask a coding assistant to prepare the manuscript or respond to a comment.

## Choose a review tool

| Your material | Download from Releases | Try it |
|---|---|---|
| A source text and a translation in any language pair | **L10n Review** · [l10n-review-0.1.1.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.1/l10n-review-0.1.1.zip) | [English and French](plugins/l10n-review/examples/Fieldnotes.tsv) |
| One source text and two translations | **L10n Review Duet** · [l10n-review-duet-0.1.1.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.1/l10n-review-duet-0.1.1.zip) | [Paired review](plugins/l10n-review-duet/examples/Reading.tsv) |

### L10n Review · Compare alternative translations

The English–French sample has two translations for “Open a document”. Select either wording in the centre and read the comment on the right explaining why the reviewer prefers *Ouvrir*.

![Two French translations of the same button and a comment comparing Ouvrir with Choisir](docs/images/review-en.png)

### L10n Review Duet · Approve each translation separately

**Duet offers a three-way comparison** of one source text and two translations side by side. Edit both translations on the same page, approve each independently and leave notes that apply to both.

![English, Simplified Chinese and Traditional Chinese side by side. The reviewer approved a change on the first row and kept the original Traditional Chinese on the second](docs/images/duet-en.png)

Compare Simplified and Traditional Chinese, Spanish as used in Spain and Mexico, or Portuguese as used in Brazil and Portugal. You can also compare translations into different languages, such as French and Japanese versions of the same English text.

When setting up Duet, the assistant identifies the source and both translation languages, including regional variants. The review page and exported lists share the same labels. For example, use `--columns "fr=French" "es-ES=Spanish (Spain)" "es-MX=Spanish (Mexico)"`. Reopening a project keeps the labels, even if you change the interface language.

## Submit review rounds and confirm tasks

Open **Round tasks** in the sidebar and select **Submit round** to seal your comments and keep reviewing. Ask your assistant to review that round, answer discussion and propose actions. Refresh the panel, edit or combine proposals, select the ones to run and confirm. Ask the assistant to pick up the confirmed tasks. The local server does not run an AI or execute comments.

Use **Submit and stop server** or close the server window. When the service receives the close event, it seals saved comments in user-review/ with a SHA-256 checksum. Your assistant can review and propose tasks offline. Reopen the project to confirm. Closing a browser tab alone leaves the server running. Each start and submission opens a new UTC timestamp file. Discussion only keeps allowTaskExtraction false. A forced stop leaves an unsealed file for manual review. A matching checksum does not prove authorship.

After a restart, verify quarantined comments before restoring them as discussion or adding them to the new round. Unfinished tasks need fresh authorization. Check interrupted work before retrying. This version requires a new project. Import a separate copy of the manuscript and keep existing projects with their original tool.

## Install an Agent Skill for Codex

With Git and Node.js 22.20+ installed, run the command for the skill you want from your project folder. Each command installs one skill from the current GitHub source (0.1.1) into `.agents/skills/`. The ZIPs above include the full 0.1.1 plugins, Windows launchers and samples.

**[L10n Review · one translation](https://www.skills.sh/zhy54/l10n-review/l10n-review)**

~~~sh
npx skills add Zhy54/L10n-review --skill l10n-review -a codex -y
~~~

**[L10n Review Duet · two translations](https://www.skills.sh/zhy54/l10n-review/l10n-review-duet)**

~~~sh
npx skills add Zhy54/L10n-review --skill l10n-review-duet -a codex -y
~~~

List both skills before installing with `npx skills add Zhy54/L10n-review --list`.

## Start a review

You need Python 3.10 or newer, a modern browser and a writable folder. The Python runtime uses only the standard library. Each ZIP supports all three interfaces and all three ways to start.

1. **Codex desktop** — Import the plugin ZIP where personal plugin uploads are available, enable it and select it in a local conversation. Provide the file path and your request.
2. **Other coding assistants** — Extract the ZIP and point the assistant at `skills/<plugin-name>/SKILL.md`. Keep the whole folder together. The assistant needs local command and file access.
3. **Without an assistant** — On Windows, drag a file or an existing project onto `Open.cmd`. Double-click it to open the sample. The commands below work from the matching extracted directory.

> Open this English–French manuscript in L10n Review. Make a separate import copy if necessary. Keep the sections and alternatives. Leave approvals to me.

> Use L10n Review Duet to compare both Chinese translations. Flag missing placeholders and suggest a correction only on the affected side.

## Files and language

[Review](plugins/l10n-review/skills/l10n-review/references/workflow.md) accepts paired UTF-8 TXT, Markdown, CSV, TSV or JSON. For [Duet](plugins/l10n-review-duet/skills/l10n-review-duet/references/paired.md), provide `key`, `source`, `target1` and `target2` columns in a UTF-8 table or equivalent JSON. Include `file` when keys repeat across files.

When an assistant sets up a new project it uses the language of your request, with English as the fallback. An explicit choice takes priority. Reopening a project keeps its saved language. To switch manually, use the bottom-left menu in Review or Reading settings in Duet.

~~~sh
python -B -X utf8 skills/l10n-review/scripts/yiyue.py examples/Fieldnotes.tsv --lang en
python -B -X utf8 skills/l10n-review-duet/scripts/duiye.py examples/Reading.tsv --lang en
~~~

The server runs on the local loopback address. Keep the terminal open until saving finishes. Reopen or move the whole `.yiyue` or `.duiye` folder. Keep it private. Previewing a candidate never approves it. Duet exports a Markdown list of approved edits and leaves resource files unchanged.

## Build

Run `python tools/package.py` from the repository root to produce both ZIPs in `dist/`. Each plugin directory is self-contained. [Version history](VERSIONING.md) · [The Unlicense](LICENSE)

Run `python -m unittest discover -s tests` to check both archives.
