# 追加建议 · Named assistant replies

Read `project.json` → `columns` in source, first translation, second translation order. The legacy ID suffixes `@zh-CN` and `@zh-TW` identify the first and second translation slots even for other languages. Use the stored labels to identify the actual languages. Without column metadata the default is English, Simplified Chinese and Traditional Chinese.

Use intake.py --translations for ordinary initial translations of missing text. Keep suggestions, reasons and signals separate. The summary reports receivedNamed by matching event IDs in saved comments, emptyFresh, untranslated, approved and log repetition statistics. A warning flags a pattern for inspection. It cannot establish whether a translation is correct or a reviewer looked at a call site.

Run commands from the installed skill folder containing SKILL.md. Keep batch files outside the plugin directory. Replace PROJECT with the project folder. Read [the protocol](ASSISTANT_PROTOCOL.md) or [中文协议](protocol.zh-CN.md) and the relevant source context. Read the summary without `--row`. List exact row and version IDs with `--index` and use them with `--row`. The result includes submitted comments, versions, participant IDs and logged events. No draft file is needed.

In a joint project, read `joint.entries[].indices` and both referenced rows. Use the exact full row ID including `@zh-CN` or `@zh-TW`. File-qualified IDs can contain JSON punctuation. A shared note belongs to the pair, so specify the affected side(s) in your response. Do not silently copy suggestions or acceptance between sides.

~~~sh
python -B -X utf8 scripts/reply.py "PROJECT"
python -B -X utf8 scripts/reply.py "PROJECT" --row "library.sort@zh-TW"
~~~

Save only new events in a separate UTF-8 JSON file outside the project. The top-level id must be the actual project ID. Replace the sample row, author, event, text and version with verified values. Register a unique assistant identity with `author` on its first event. Use `authorId` thereafter. Do not sign as the owner, a human, or a different assistant.

~~~json
{
  "format": "yiyue/reply-1",
  "id": "PROJECT_ID",
  "replies": [
    {"id":"library.sort@zh-TW","author":{"id":"editor-a","type":"assistant","name":"Editor A"},"eventId":"note-001","target":"v1","text":"This wording matches the menu label."}
  ]
}
~~~

Use `target` for a version, `candidate` for new wording or neither for a whole-row comment. Keep nonempty `text` in every event. Use `recommended: true` only with a version or candidate. An eventId is unique per author and row. Reuse the identical event for a retry. A changed event needs a new ID. The helper accepts named assistant events only and preserves older log entries. For context, use research.py show PROJECT --row ROW_ID to consult the current terminology, related findings and historical examples before proposing a change.

~~~sh
python -B -X utf8 scripts/reply.py "PROJECT" "notes.reply.json"
python -B -X utf8 scripts/reply.py "PROJECT" "notes.reply.json" --apply
~~~

第一条只校验。确认范围和授权后再运行第二条。按顺序追加，任何一条无效则整批不写。遇到并发或编号冲突先复核最新日志。`appended` 只表示写入回复日志，重复提交同一批会返回 0。浏览器保存完毕、退出输入框和弹窗后自动读取。再次使用 `--row` 检查 `records[].comments` 中的 `authorId`、`eventId`（前缀 `id:`）和实际 `target`。仅在 `events` 中出现表示尚未确认页面接收。`approved` 只由审阅者决定。
