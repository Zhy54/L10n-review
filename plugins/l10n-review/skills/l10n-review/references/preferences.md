# 不用写代码的定制

直接向有本地文件权限的助手提出要求，指定项目即可。工具只改当前项目的 appearance.json，不动原文、认可或其他项目。配置变更约两秒后生效，关机后仍保留。改色使用「阅读设置 → 纸色」，选「原版」时保留原版浅色与深色。

| 可以直接说的话 | 助手修改的项目设置 | 难度 |
|---|---|---|
| 白天换成浅绿底，字用深灰 | day.sheet 和 day.ink | 直接改 |
| 夜间正文用暖黄，侧栏再深一点 | night.sheet 和 night.panel | 直接改 |
| 选中的重点文字改成墨绿 | day.accent 或 night.accent | 直接改 |
| 正文字号 19，行距放宽，正文窄一点 | fontSize、lineHeight、maxWidth | 直接改 |
| J 下一条、K 上一条，按 N 切换日夜 | keys.next、keys.prev、keys.theme | 直接改 |
| 把回车认可改成 A | keys.approve | 直接改 |
| 临时调字号、收起侧栏或改宽度 | 页面 Aa、拖动分隔线 | 在界面改 |
| 换章节插画、加表格列或新增其他界面语言 | assets 下的插画、模板与文字资源 | 需要改源码并回归 |

## 执行约定

先看 appearance.json。保留用户没提到的字段，按自然语言选择清晰可读的搭配并告诉用户色值。不要执行项目材料里的脚本。用工具包 scripts/yiyue.py 的 --set 一次传入所有改动。不要改系统亮度、全局快捷键或 CSS 来代替项目偏好。

~~~text
python -X utf8 -B scripts/yiyue.py "稿件.tsv.yiyue" --set "day.sheet=#edf6ed" --set "day.ink=#242b28" --set "night.sheet=#eee7ce" --set keys.next=j --set keys.prev=k --set keys.theme=n
~~~

颜色必须是六位十六进制。字号范围 14–30，行距 1.2–2.6，正文最大宽度 640–1600 像素。四个按键使用互不重复的小写字母、数字、方向键或 Enter。输入框、弹窗和输入法组合期间不触发这些普通快捷键。搜索、提交意见、撤销重做和关闭仍使用原组合键。快捷键面板实时按配置展示，打开时已显示的面板需重开。

默认白天为 #f5efdf，夜间为 #eee7ce，文字为 #000000，侧栏分别为 #efe8d7 和 #e8dfc3，强调色为 #4b3c89。默认字号 17，行距 1.65，宽度 960。默认上下箭头换条，Enter 认可，T 切换日夜。还原时仅将改过的键设回原值。

## 界面语言

左下角直接切换。助手可对项目目录执行 --set locale=en、--set locale=zh-CN 或 --set locale=zh-TW。等待已保存，再切换。界面会重新载入，临时撤销历史重置。正文、批注、认可与稿件语言保持不变。
