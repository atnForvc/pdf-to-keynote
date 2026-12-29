# PDF 轉 Keynote

在 iPad、iPhone 或電腦上選一份或拖進一份 PDF，每頁轉成高解析圖片，組成 Keynote（.key）、PowerPoint（.pptx）或圖片壓縮檔（.zip）。所有處理都在裝置上完成，檔案不會上傳。

- `key.js`：以 Keynote 存出的空白檔（`lib/template.bin`）為底產生 .key。Apple 沒有公開這個格式，Keynote 大改版後可能需要更新範本；打不開時可改用 .pptx。
- `zip.js`：不壓縮的 ZIP 讀寫。

使用 [PDF.js](https://github.com/mozilla/pdf.js)（Apache 2.0）與 [PptxGenJS](https://github.com/gitbrent/PptxGenJS)（MIT）。
