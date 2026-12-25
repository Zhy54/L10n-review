# L10n Review Duet

Open this folder with the L10n Review Duet skill. Use the language menu at the bottom left. Wait for the project to finish saving before switching languages or closing the launcher. Reloading clears the in-memory undo history. Keep this directory private. Assistants must follow [the file protocol](ASSISTANT_PROTOCOL.md) and never read progress.private.json.

# L10n-对页 · 双语项目

请在 Codex 中指定 L10n-对页 插件并提供这个目录的路径。原稿不必重复导入。审阅结束时等页面显示已保存再关闭启动窗口。不要同时编辑两个窗口。

项目入口为 project.json。工作稿 reviews.json 保存原文、目录、候选和人工决定，replies.json 是助手的追加入口。progress.private.json 为界面私有文件，禁止助手访问。appearance.json 仅存阅读偏好。

接手时读 [中文协议](protocol.zh-CN.md) 或 [English protocol](ASSISTANT_PROTOCOL.md)。改变配色和快捷键见 [定制](preferences.md)。不要上传本目录，不把导出的翻译文件视为已发布。
