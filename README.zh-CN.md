# L10n Review

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

把译稿按章节读下去，遇到拿不准的句子，可以并排比较几种译法，给其中一版留意见，最后认可想保留的那一版。两个工具都在本机浏览器中运行，也可以让编程助手整理来稿、回应批注。

## 下载哪一个

| 手上的材料 | 在 Releases 中选择 | 试读 |
|---|---|---|
| 一份原文和一份译文，语种不限 | **L10n-译阅** · [l10n-review-0.1.0.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.0/l10n-review-0.1.0.zip) | [英法双语稿](plugins/l10n-review/examples/Fieldnotes.tsv) |
| 三语联合对比，一份原文、两种译文 | **L10n-对页** · [l10n-review-duet-0.1.0.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.0/l10n-review-duet-0.1.0.zip) | [简繁联审表](plugins/l10n-review-duet/examples/Reading.tsv) |

**对页支持三语联合对比**，把一份原文和两种译文并排显示。你可以在同一页编辑两种译文，分别认可，也可以给两侧留下共同意见。

既可以对照简体中文和繁体中文、西班牙和墨西哥的西班牙语、巴西和葡萄牙的葡萄牙语，也可以对照两种不同的语言，例如同一份英文原稿的法语和日语译文。

助手部署对页时，会根据原文和两种译文的实际语种、地区设置列名。联审页和导出清单使用相同的名称。例如，法语原文配两种西班牙语译文时，可用 `--columns "fr=法语" "es-ES=西班牙语（西班牙）" "es-MX=西班牙语（墨西哥）"`。续阅和切换界面语言时保留列名。

## 在 Codex 项目中安装单个技能

安装 Git 和 Node.js 22.20 或更高版本后，在项目目录中按需运行下面的一条命令。每条命令从 GitHub 当前源码（0.1.1 Beta 1）安装一个技能到 `.agents/skills/`。如需完整的 Codex 插件、Windows 启动器和示例，请下载上方的 0.1.0 正式版 ZIP。

**[译阅 · 一份译文](https://www.skills.sh/zhy54/l10n-review/l10n-review)**

~~~sh
npx skills add Zhy54/L10n-review --skill l10n-review -a codex -y
~~~

**[对页 · 两种译文](https://www.skills.sh/zhy54/l10n-review/l10n-review-duet)**

~~~sh
npx skills add Zhy54/L10n-review --skill l10n-review-duet -a codex -y
~~~

运行 `npx skills add Zhy54/L10n-review --list` 可在安装前查看两个技能。

## 开始审阅

需要 Python 3.10 或更高版本、现代浏览器和可写的稿件目录。运行时只用 Python 标准库。每个 ZIP 都含三种界面语言，任选一种方式打开即可。

1. **Codex 桌面端**　通过个人插件导入入口上传对应 ZIP 并启用。在本地会话中选中插件，给出文件路径和要求。导入入口以账户实际可用功能为准。
2. **其他 AI 编程助手**　解压后保留整个目录，告诉助手先读 `skills/<插件名>/SKILL.md`。助手需要能读写本地文件、执行命令。
3. **自己打开**　在 Windows 上把稿件或已有项目拖到 `Open.cmd`，双击可打开示例。也可以在相应解压目录运行下方命令。

> 用译阅打开这份英法双语稿。需要转换格式时另存副本，保留章节和备选，最后由我认可。

> 用对页核对简繁两侧的占位符。哪一侧漏了，就只给那一侧追加候选和理由。

## 稿件和界面语言

[译阅](plugins/l10n-review/skills/l10n-review/references/workflow.md)支持明确配对的 UTF-8 TXT、Markdown、CSV、TSV 和 JSON。[对页](plugins/l10n-review-duet/skills/l10n-review-duet/references/paired.md)可用含 `key`、`source`、`target1`、`target2` 四列的 UTF-8 表格或等价 JSON。不同文件出现同名键时，加一列 `file`。

助手新建项目时按你提出请求的语言选择界面。用中文请助手打开英法稿，界面也会用中文。明确指定时以指定为准，暂不支持的语言默认用英文。续阅沿用项目设置。手动切换时，译阅用左下角语言菜单，对页用「阅读设置」。

~~~sh
python -B -X utf8 skills/l10n-review/scripts/yiyue.py examples/Fieldnotes.tsv --lang zh-CN
python -B -X utf8 skills/l10n-review-duet/scripts/duiye.py examples/Reading.tsv --lang zh-CN
~~~

审阅服务只在本机回环地址运行。等页面显示已保存，再关闭页面和启动窗口。续阅或迁移时保留整个 `.yiyue` 或 `.duiye` 目录，注意保护其中的私人数据。试读候选不会自动认可。对页可导出已认可改动的 Markdown 清单，原资源文件保持不变。

## 构建

在仓库根目录运行 `python tools/package.py`，两个独立 ZIP 会生成到 `dist/`。每个插件目录都能独立使用。[版本记录](VERSIONING.md) · [The Unlicense](LICENSE)

运行 `python -m unittest discover -s tests` 可检查两个发行包。
