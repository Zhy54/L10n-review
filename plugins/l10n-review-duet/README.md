# L10n Review Duet 0.1.1 Beta 1

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

**Duet offers a three-way comparison** of one source text and two translations side by side. Edit both translations on the same page, approve each independently and leave notes that apply to both.

Compare Simplified and Traditional Chinese, Spanish as used in Spain and Mexico, or Portuguese as used in Brazil and Portugal. You can also compare translations into different languages, such as French and Japanese versions of the same English text.

When setting up Duet, the assistant identifies the source and both translation languages, including regional variants. The review page and exported lists share the same labels. For example, use `--columns "fr=French" "es-ES=Spanish (Spain)" "es-MX=Spanish (Mexico)"`. Reopening a project keeps the labels, even if you change the interface language.

[SKILL.md](skills/l10n-review-duet/SKILL.md) · [Examples](examples/) · [The Unlicense](LICENSE)

## Start a review

You need Python 3.10 or newer, a modern browser and a writable folder. The Python runtime uses only the standard library. Each ZIP supports all three interfaces and all three ways to start.

1. **Codex desktop** — Import the plugin ZIP where personal plugin uploads are available, enable it and select it in a local conversation. Provide the file path and your request.
2. **Other coding assistants** — Extract the ZIP and point the assistant at `skills/l10n-review-duet/SKILL.md`. Keep the whole folder together. The assistant needs local command and file access.
3. **Without an assistant** — On Windows, drag a file or an existing project onto `Open.cmd`. Double-click it to open the sample. The commands below work from the matching extracted directory.

> Use L10n Review Duet to compare both Chinese translations. Flag missing placeholders and suggest a correction only on the affected side.

When an assistant sets up a new project it uses the language of your request, with English as the fallback. An explicit choice takes priority. Reopening a project keeps its saved language. To switch manually, use the bottom-left menu in Review or Reading settings in Duet.

~~~sh
python -B -X utf8 skills/l10n-review-duet/scripts/duiye.py examples/Reading.tsv --lang en
~~~

The server runs on the local loopback address. Keep the terminal open until saving finishes. Reopen or move the whole `.yiyue` or `.duiye` folder. Keep it private. Previewing a candidate never approves it. Duet exports a Markdown list of approved edits and leaves resource files unchanged.
