# 三语联审 · Paired import

For new translations use intake.py --translations as shown in SKILL.md. Reserve reply.py for specific feedback. Both target1 and target2 are originals. A column title cannot change this. Example legacy input with no existing Taiwanese translation follows. The internal suffixes @zh-CN and @zh-TW identify slots 1 and 2 regardless of display labels.

~~~json
[{"key":"ok","source":"OK","target1":"确定","target2":"","newtw":"確定","why":"台湾繁中按钮与同组用语一致。"}]
~~~

Legacy tables use `key`, `source`, `target1` and `target2`. Headers matching all three distinct language tags or all three display names are also accepted with `--columns`. Preserve source order and key context.

~~~sh
python -B -X utf8 scripts/duiye.py "INPUT" --prepare --lang zh-CN --columns "fr=法语" "es-ES=西班牙语（西班牙）" "es-MX=西班牙语（墨西哥）"
~~~

The three labels are saved in `project.json` and used for the page and exported lists. Supply quoted names with or without tags. To correct labels, close the service, repeat `--prepare --columns ...` on the project directory and reopen it. This changes labels without swapping translations. Existing projects without these settings retain their original headings. New regional variants need distinct labels.

## 兼容旧表头 · Legacy example

Input is UTF-8 CSV, TSV, Markdown with headings and complete pipe tables, or a JSON array of string-valued records. Use a unique key within each file. The table below uses real column names.

| key | en | zh-CN | zh-TW |
| --- | --- | --- | --- |
| menu.open | Open | 打开 | 開啟 |

`key` / 键、`en` / 英文、`zh-CN` / 简中、`zh-TW` / 繁中。后两列存原译。也可用 简中原译、繁中原译，另加 简中候选、繁中候选（英文 newcn、newtw）。原译缺失保留该列并填空字符串。候选空白表示无新增版本。CSV 和 TSV 缺少末尾候选或依据列时按空值导入并提示核对。不要省略中间列或缺译的原译列。可选 文件 / file、分组 / section、依据 / context。Markdown 须有首尾竖线和分隔行。保留原稿，另存结构化副本，避免把加粗终审稿当成原译。

~~~json
[{"file":"menu.json","key":"open","en":"Open","cn":"打开","tw":"開啟","newtw":"開啟檔案","context":"File menu"}]
~~~

Run `python -B -X utf8 scripts/duiye.py "INPUT" --prepare` from the skill directory. Verify pair and row counts, both languages, source files and version order. A blank original remains v1. Each key maps to two rows through `joint.entries[].indices`. Read the stored IDs even when a file name or quote is present. Shared notes live in `joint.entries[].notes`. Use [named replies](replies.md) for one or both rows. Approval is independent on each side. The final list includes accepted changes only, falling back to the original for the other side.
