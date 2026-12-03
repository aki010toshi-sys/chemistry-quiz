# 化学 正誤問題ドリル

高校化学の正誤問題をランダム出題する静的サイトです。年度・試験・日程・分野で絞り込めます。

`index.html` をブラウザーで開くと、同梱のオリジナル例題を試せます。`bank-v5.js` の `bank` 配列を同じ形式の問題データに差し替えて使えます。本番の過去問データはこの配布用ソースに含めていません。

## ライセンス

同梱のコードとオリジナル例題は [MIT License](LICENSE) で配布します。

## ChatGPTによる誤答分析

`chatgpt/` に、公式SDKでのMac認証、暗号化ストレージへの認証情報の取り込み、分析処理、Flaskルートを収録しています。静的サイト単独でも例題を解けます。誤答分析には、ChatGPTの利用許可を得た接続と、所有者のログインセッションが必要です。

- SDKをビルドしてから、Electronで `chatgpt/connect.mjs` を起動し、引数にSDKのチェックアウト先を指定します。
- VPSでは `analyze.mjs` と `import.mjs`、Node.js 24、ビルド済みSDKを非公開領域に置きます。VPS固有のホストIDを先に作り、公式の自己ホスト手順に従って保護された接続情報を転送します。
- Flask側では `route.py` の `register(app, owner)` を呼び、ログインとCSRFを検証する `owner` デコレーターを渡します。分析ルートは所有者のユーザー名と管理者ロールも確認します。配置先が異なる場合はルートと分析スクリプトのパス設定を合わせてください。
- 分析側と出題側は同じ版の問題バンクを使います。認証情報、暗号化キー、過去問バンクは配布物に含めません。

[OpenAI公式の自己ホスト手順](https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms) · [公式SDK](https://github.com/openai/sign-in-with-chatgpt-devkit)
