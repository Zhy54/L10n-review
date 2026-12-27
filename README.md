# L10n Review

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

Read a translation in context, compare alternatives and leave a decision on the exact wording you want to keep. Both tools run locally in a browser. You can ask a coding assistant to prepare the manuscript or respond to a comment.

## Choose a review tool

| Your material | Download from Releases | Try it | skills.sh |
|---|---|---|---|
| A source text and a translation in any language pair | **L10n Review** · [l10n-review-0.1.2.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.2/l10n-review-0.1.2.zip) | [English and French](plugins/l10n-review/examples/Fieldnotes.tsv) | [l10n-review](https://www.skills.sh/zhy54/l10n-review/l10n-review) |
| One source text and two translations | **L10n Review Duet** · [l10n-review-duet-0.1.2.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.2/l10n-review-duet-0.1.2.zip) | [Paired review](plugins/l10n-review-duet/examples/Reading.tsv) | [l10n-review-duet](https://www.skills.sh/zhy54/l10n-review/l10n-review-duet) |

### L10n Review · Compare alternative translations

The English–French sample has two translations for “Open a document”. Select either wording in the centre and read the comment on the right explaining why the reviewer prefers *Ouvrir*.

![Two French translations of the same button and a comment comparing Ouvrir with Choisir](docs/images/review-en.png)

### L10n Review Duet · Approve each translation separately

**Duet offers a three-way comparison** of one source text and two translations side by side. Edit both translations on the same page, approve each independently and leave notes that apply to both.

![English, Simplified Chinese and Traditional Chinese side by side. The reviewer approved a change on the first row and kept the original Traditional Chinese on the second](docs/images/duet-en.png)

Compare Simplified and Traditional Chinese, Spanish as used in Spain and Mexico, or Portuguese as used in Brazil and Portugal. You can also compare translations into different languages, such as French and Japanese versions of the same English text.

When setting up Duet, the assistant identifies the source and both translation languages, including regional variants. The review page and exported lists share the same labels. For example, use `--columns "fr=French" "es-ES=Spanish (Spain)" "es-MX=Spanish (Mexico)"`. Reopening a project keeps the labels, even if you change the interface language.

## Review terms and sources in context

Open **Preparation** to read the project brief, browse the glossary and check where a recommendation came from. Select **Brief** beside an entry to see the evidence for that key and language. A term warning can reflect spacing, markup or a different sense of the word. Check the sentence before changing the translation.

When an assistant prepares a project, it can keep existing translations as the first version and fill gaps with a separate draft. A second assistant can read the discussion and reply under its own name. Previewing a suggestion leaves approval to you. Save reusable instructions under **Prompts** and copy them to the assistant when needed.

[Download both sample projects](https://github.com/Zhy54/L10n-review/releases/download/v0.1.2/L10n-review-examples-0.1.2.zip) and unzip them alongside the tool you chose. Drag the entire `Leaf.zh-CN.yiyue` folder onto L10n Review’s `Open.cmd` to compare two uses of *Pin*. Open `StoryPad.duiye` with Duet to compare the original Simplified Chinese translation of *Archive*, a suggested change and a first draft in Traditional Chinese. Both examples use fictional products and Chinese review notes.

## Submit review rounds and confirm tasks

Open **Round tasks** in the sidebar and select **Submit round** to seal your comments and keep reviewing. Ask your assistant to review that round, answer discussion and propose actions. Refresh the panel, edit or combine proposals, select the ones to run and confirm. Ask the assistant to pick up the confirmed tasks. The local server does not run an AI or execute comments.

Use **Submit and stop server** or close the server window. When the service receives the close event, it seals saved comments in user-review/ with a SHA-256 checksum. Your assistant can review and propose tasks offline. Reopen the project to confirm. Closing a browser tab alone leaves the server running. Each start and submission opens a new UTC timestamp file. Discussion only keeps allowTaskExtraction false. A forced stop leaves an unsealed file for manual review. A matching checksum does not prove authorship.

After a restart, verify quarantined comments before restoring them as discussion or adding them to the new round. Unfinished tasks need fresh authorization. Check interrupted work before retrying. Keep a complete copy of an existing project and its original tool. Try 0.1.2 on a copy. For a new review, start with a separate copy of the source. L10n Review can recover saved decisions from supported legacy single-file projects with `--history`. Check the restored versions and approvals before continuing.

## Install an Agent Skill for Codex

With Git and Node.js 22.20+ installed, run the command for the skill you want from your project folder. Each command installs one skill from the current GitHub source (0.1.2) into `.agents/skills/`. The ZIPs above include the full 0.1.2 plugins, Windows launchers and samples.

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
