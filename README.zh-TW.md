# L10n Review

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

按章節讀譯稿，遇到難以取捨的句子，可以並排比較幾種譯法，針對某個版本留言，再認可想保留的版本。兩套工具都在本機瀏覽器執行，也可以請程式設計助理整理稿件、回覆批註。

## 選擇審閱工具

| 手上的材料 | 在 Releases 選擇 | 試讀 | skills.sh |
|---|---|---|---|
| 一份原文和一份譯文，語言不限 | **L10n-譯閱** · [l10n-review-0.1.2.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.2/l10n-review-0.1.2.zip) | [英法雙語稿](plugins/l10n-review/examples/Fieldnotes.tsv) | [l10n-review](https://www.skills.sh/zhy54/l10n-review/l10n-review) |
| 三語聯合對照，一份原文、兩種譯文 | **L10n-對頁** · [l10n-review-duet-0.1.2.zip](https://github.com/Zhy54/L10n-review/releases/download/v0.1.2/l10n-review-duet-0.1.2.zip) | [簡繁聯審表](plugins/l10n-review-duet/examples/Reading.tsv) | [l10n-review-duet](https://www.skills.sh/zhy54/l10n-review/l10n-review-duet) |

### 譯閱 · 比較同一句的不同譯法

在英法範例稿裡，「Open a document」有兩種譯法。中間可以切換候選譯文，右側的留言說明了保留 *Ouvrir* 的理由。

![譯閱顯示同一個按鈕的兩種法文譯法，右側討論 Ouvrir 和 Choisir 的差異](docs/images/review-zh-TW.png)

### 對頁 · 分別認可兩種譯文

**對頁支援三語聯合對照**，將一份原文和兩種譯文並排顯示。你可以在同一頁編輯兩種譯文，分別認可，也可以為兩側留下共同意見。

![英文原文、簡體中文和繁體中文並排顯示。第一筆認可簡體中文的修改，第二筆沿用繁體中文的原譯](docs/images/duet-zh-TW.png)

除了簡體中文和繁體中文，也能比較西班牙和墨西哥的西班牙語、巴西和葡萄牙的葡萄牙語，或是兩種不同的語言，例如同一份英文原稿的法語和日語譯文。

助理設定對頁時，會依原文和兩種譯文的實際語言與地區設定欄名。聯審頁和匯出清單使用相同的名稱。例如，法文原稿搭配兩種西班牙文譯文時，可用 `--columns "fr=法文" "es-ES=西班牙文（西班牙）" "es-MX=西班牙文（墨西哥）"`。重新開啟專案或切換介面語言時，欄名都會保留。

## 依語境核對術語與譯法

開啟「譯前資料」查看調研報告、術語庫和資料出處。按一下條目旁的「依據」，即可查看該語言的過往譯例和用詞建議。字間空格、格式標記和一詞多義都可能觸發術語提示，請依上下文判斷。

請助理整理稿件時，可以保留既有譯文，將補譯另列為初稿。換一位助理接手時，可以請它在同一專案中讀完討論，署名回覆。試讀候選譯文不會自動認可。常用的審校要求可以存到「提示管理」，需要時再複製給助理。

[下載兩份範例專案](https://github.com/Zhy54/L10n-review/releases/download/v0.1.2/L10n-review-examples-0.1.2.zip)，將範例和對應的工具分別解壓縮。把整個 `Leaf.zh-CN.yiyue` 資料夾拖曳到譯閱的 `Open.cmd` 上，比較 *Pin* 在工具列與詳細資料頁面的不同譯法。用對頁開啟 `StoryPad.duiye`，即可同時看到 *Archive* 的簡中原譯「删除」、修改建議「归档」和繁中初譯「封存」。兩項產品均為虛構範例。

## 提交本輪意見並確認任務

在側欄開啟「本輪任務」，按「提交本輪」封存本人的意見，即可繼續審閱。請助理整理指定輪次，直接回覆討論，只將需要操作的內容列為候選任務。重新整理面板後可編輯、拆分、合併或暫緩，勾選確認後再請助理領取執行。網頁服務不會自行呼叫 AI 或執行留言。

按「提交並結束服務」或關閉服務視窗。服務收到關閉通知時，會將已儲存的本人意見按輪封存至 user-review/，附 SHA-256 校驗檔。之後可請助理離線整理，重新開啟專案再確認執行。只關閉瀏覽器分頁不會結束服務。每次啟動和提交都會建立新的 UTC 時間戳記檔。選擇「僅存為討論」時，allowTaskExtraction 維持為 false。強制結束後未封存的意見須手動複核。校驗相符不代表已確認作者身分。

重新啟動後請逐一複核隔離的意見，再選擇僅還原討論或納入本輪。未執行的任務需要重新授權，執行中斷的任務請先核實結果。既有專案請保留完整資料夾與原版工具，使用副本試用 0.1.2。建立新專案時請使用原稿副本。譯閱可用 `--history` 從部分舊版單一檔案專案還原已儲存的決定，還原後請核對版本與認可結果。

## 在 Codex 專案中安裝單一技能

安裝 Git 和 Node.js 22.20 或更新版本後，在專案資料夾中依需求執行下方其中一個指令。每個指令會從 GitHub 目前的原始碼（0.1.2）安裝一個技能到 `.agents/skills/`。如需完整的 Codex 外掛程式、Windows 啟動器和範例，請下載上方的 0.1.2 正式版 ZIP。

**[譯閱 · 一份譯文](https://www.skills.sh/zhy54/l10n-review/l10n-review)**

~~~sh
npx skills add Zhy54/L10n-review --skill l10n-review -a codex -y
~~~

**[對頁 · 兩種譯文](https://www.skills.sh/zhy54/l10n-review/l10n-review-duet)**

~~~sh
npx skills add Zhy54/L10n-review --skill l10n-review-duet -a codex -y
~~~

執行 `npx skills add Zhy54/L10n-review --list` 可在安裝前查看兩個技能。

## 開始審閱

需要 Python 3.10 以上版本、現代瀏覽器和可寫入的稿件資料夾。執行時只用 Python 標準函式庫。每個 ZIP 都包含三種介面語言，可依習慣選擇以下方式。

1. **Codex 桌面版**　透過個人外掛程式匯入功能上傳對應的 ZIP 並啟用。在本機對話中選取外掛程式，提供檔案路徑和需求。匯入功能依帳戶權限而定。
2. **其他 AI 程式設計助理**　解壓縮後保留完整資料夾，請助理先讀 `skills/<外掛程式名稱>/SKILL.md`。助理需要能讀寫本機檔案並執行指令。
3. **自行開啟**　在 Windows 上把稿件或既有專案拖曳到 `Open.cmd`，按兩下可開啟範例。也可在對應的解壓縮目錄執行下方指令。

> 用譯閱開啟這份英法雙語稿。需要轉換格式時請另存副本，保留章節和備選譯文，最後由我認可。

> 用對頁核對簡繁兩側的預留位置。若有遺漏，只在有問題的那一側新增候選譯文和理由。

## 稿件與介面語言

[譯閱](plugins/l10n-review/skills/l10n-review/references/workflow.md)支援明確配對的 UTF-8 TXT、Markdown、CSV、TSV 和 JSON。[對頁](plugins/l10n-review-duet/skills/l10n-review-duet/references/paired.md)可使用含 `key`、`source`、`target1`、`target2` 四欄的 UTF-8 表格或等效 JSON。不同檔案若有同名鍵，請加上 `file` 欄。

助理建立專案時會依照你提出要求時所用的語言選擇介面。用繁體中文請助理開啟英法稿，介面也會用繁體中文。指定語言時以指定為準，暫不支援的語言預設使用英文。繼續審閱時沿用專案設定。手動切換時，譯閱使用左下角的語言選單，對頁使用「閱讀設定」。

~~~sh
python -B -X utf8 skills/l10n-review/scripts/yiyue.py examples/Fieldnotes.tsv --lang zh-TW
python -B -X utf8 skills/l10n-review-duet/scripts/duiye.py examples/Reading.tsv --lang zh-TW
~~~

審閱服務只在本機回送位址執行。等頁面顯示已儲存，再關閉頁面和啟動視窗。重新開啟或移轉時，請保留整個 `.yiyue` 或 `.duiye` 資料夾，並保護其中的私人資料。試讀候選譯文不會自動認可。對頁可匯出已認可變更的 Markdown 清單，原始資源檔案維持不變。

## 建置

在儲存庫根目錄執行 `python tools/package.py`，即可在 `dist/` 取得兩份獨立 ZIP。每個外掛程式資料夾均可獨立使用。[版本紀錄](VERSIONING.md) · [The Unlicense](LICENSE)

執行 `python -m unittest discover -s tests` 可檢查兩個發行包。
