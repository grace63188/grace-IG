# grace-ig

校長IG中心（校長 IG 首頁連結網站）：`https://grace63188.github.io/grace-IG/`

- **網站檔案**：`index.html`、`privacy.html`（隱私權政策）、`assets/`（樣式、程式、圖片）、`data/`（活動、諮詢、直播、PODCAST 資料）
- **App 化**：`manifest.webmanifest`、`sw.js`（頁面與 `data/` 一律走網路，只快取帶版本參數的 `assets/`；離線時顯示 `offline.html`）；圖示在 `assets/app/`（`icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png`），換圖只需取代同名檔案；圖示款式為「書套抽卡」（金框黑曜石卡片自緞面灰書套抽出一半、上緣拇指缺口、卡面完整金色 Logo）；分頁圖示為同一款式的圓角透明底版本：根目錄 `favicon.ico`（16／32／48）與 `assets/app/favicon-48.png`、`favicon-32.png`、`favicon-16.png`，三個頁面的連結都帶版本參數；分享縮圖 `assets/og-pass.jpg`
- **部署版本**：資源版本參數（`?v=`）與 `sw.js` 的 `VERSION` 一起更新
- **自動更新**：`.github/workflows/`（直播每月 26 日、PODCAST 每天一次＋後台手動、保持啟用每週）與 `scripts/`
- **直播隱私**：行事曆只取標題為「IG直播」的行程，其他行程不會寫入
- **設定說明**：見 [SETUP.md](SETUP.md)
