# コアサーバー（https://hub.csmarin.com/）配置手順【追加費用0円】

## 1. コアサーバー側でサブドメインを追加
1. コアサーバーの管理パネルで **`hub.csmarin.com`** をドメイン設定に追加します（`www.csmarin.com` や `bilog.csmarin.com` と同じサーバー内）。
2. 無料SSL（Let's Encrypt 等）を有効にします。
3. コアサーバー上の **`public_html/hub.csmarin.com`** のIPアドレスを控えます。

## 2. Cloudflare DNS をコアサーバーに向ける
Cloudflare → `csmarin.com` → **DNS** → **レコード** で、既存の `hub` の `CNAME` を削除し、次を追加します。
- **タイプ**：`A`
- **名前**：`hub`
- **IPv4アドレス**：コアサーバーのIPアドレス（`bilog` や `www` と同じIP）
- **プロキシステータス**：まずは **DNSのみ（グレーの雲）** にしてSSL証明書の発行が通ったら、必要に応じてオレンジの雲（SSL/TLSモード：フル / フル(厳密)）に変更します。

## 3. ビルドしてアップロード
1. プロジェクトをビルドして **`dist/`** の中身をすべて **`public_html/hub.csmarin.com/`** にアップロードします。
2. この **`coreserver/`** フォルダの中身も、同じ場所に重ねてアップロードします。
   - `coreserver/.htaccess` → `public_html/hub.csmarin.com/.htaccess`
   - `coreserver/api/bilog-upcoming.php` → `public_html/hub.csmarin.com/api/bilog-upcoming.php`
   - `coreserver/api/bilog-widget-config.php` → `public_html/hub.csmarin.com/api/bilog-widget-config.php`

## 4. Firebase の承認済みドメインを追加
Firebase Console → **Authentication** → **設定** → **承認済みドメイン** に次を追加します。
- `hub.csmarin.com`
- `bilog.csmarin.com`

## 5. 動作確認
- `https://hub.csmarin.com/` が開くこと
- `https://hub.csmarin.com/api/bilog-upcoming` で予定JSONが返ること
- `https://hub.csmarin.com/api/bilog-widget-config` で設定JSONが返ること
- `https://hub.csmarin.com/bilog-widget.js` が開くこと
- Bilog側のウィジェット読み込みURLを `https://hub.csmarin.com/bilog-widget.js` にすれば完了！
