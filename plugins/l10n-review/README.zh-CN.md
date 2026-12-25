# L10n Review 0.1.1 Beta 1

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

按章节审阅双语稿，比较候选译文，逐版讨论和认可。

[SKILL.md](skills/l10n-review/SKILL.md) · [Examples](examples/) · [The Unlicense](LICENSE)

## 开始审阅

需要 Python 3.10 或更高版本、现代浏览器和可写的稿件目录。运行时只用 Python 标准库。每个 ZIP 都含三种界面语言，任选一种方式打开即可。

1. **Codex 桌面端**　通过个人插件导入入口上传对应 ZIP 并启用。在本地会话中选中插件，给出文件路径和要求。导入入口以账户实际可用功能为准。
2. **其他 AI 编程助手**　解压后保留整个目录，告诉助手先读 `skills/l10n-review/SKILL.md`。助手需要能读写本地文件、执行命令。
3. **自己打开**　在 Windows 上把稿件或已有项目拖到 `Open.cmd`，双击可打开示例。也可以在相应解压目录运行下方命令。

> 用译阅打开这份英法双语稿。需要转换格式时另存副本，保留章节和备选，最后由我认可。

助手新建项目时按你提出请求的语言选择界面。用中文请助手打开英法稿，界面也会用中文。明确指定时以指定为准，暂不支持的语言默认用英文。续阅沿用项目设置。手动切换时，译阅用左下角语言菜单，对页用「阅读设置」。

~~~sh
python -B -X utf8 skills/l10n-review/scripts/yiyue.py examples/Fieldnotes.tsv --lang zh-CN
~~~

审阅服务只在本机回环地址运行。等页面显示已保存，再关闭页面和启动窗口。续阅或迁移时保留整个 `.yiyue` 或 `.duiye` 目录，注意保护其中的私人数据。试读候选不会自动认可。对页可导出已认可改动的 Markdown 清单，原资源文件保持不变。
