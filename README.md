# gpt-realtime-app

Realtime API を使った音声会話アプリです。`frontend` と `backend` を分離し、WebRTC でブラウザ音声会話を行い、終了時にセッション利用量サマリを表示します。

## Structure

- `frontend`: React + Vite の Web UI
- `backend`: Express の Realtime client secret API
- `docs/realtime-app-design.md`: 設計書

## Setup

1. ルートに `.env` を作成し、`.env.example` を参考に `OPENAI_API_KEY` を設定します。
2. `npm install` をルートで実行します。
3. バックエンドは `npm run dev:backend` で起動します。
4. フロントエンドは `npm run dev:frontend` で起動します。

## Notes

- 現在の UI は添付スクリーンショットを参考にしたダークテーマ構成です。
- `Automatic turn detection = Disabled` の完全手動モードは未実装です。
- セッション終了時には開始/終了時刻、音声長、`response.done.usage` の合算を表示します。
