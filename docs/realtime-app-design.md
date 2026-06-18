# GPT Realtime Web App 設計書

## 1. 目的

OpenAI Realtime API を利用し、ブラウザからの音声入力、assistant のテキスト回答表示、assistant 音声出力を行う Web アプリケーションを構築する。

本アプリは以下を満たす。

- 音声対話はユーザー操作で開始・終了する
- フロントエンドとバックエンドを分離する
- セッション終了時に、当該セッションの利用実績と対話時間情報を確認できる
- Web UI は添付スクリーンショットのレイアウトとトーンをベースに実装する

## 2. 前提・設計方針

### 2.1 前提

- 参照 UI は添付スクリーンショットを基準とする
- 現時点のワークスペースには参照 HTML は存在しないため、本設計書ではスクリーンショットから読み取れる画面構成・視覚トーンを UI 要件として定義する
- OpenAI Realtime API はブラウザ接続に WebRTC を推奨しているため、フロントエンドから OpenAI Realtime へは WebRTC で接続する
- バックエンドは OpenAI API キーを保持し、ブラウザには短命な client secret のみを払い出す
- 利用量の集計は主として `response.done` の `usage` を利用する
- 入力音声の文字起こし利用量が必要な場合に備え、`conversation.item.input_audio_transcription.completed` イベントも受信・保持する

### 2.2 設計方針

- 低遅延な会話体験を優先し、音声入出力はブラウザと OpenAI Realtime 間で直接やり取りする
- API キー秘匿のため、OpenAI 標準 API キーはバックエンド以外に出さない
- セッション開始・終了は UI ボタンで明示的に制御する
- セッション中のメトリクスはフロントエンドで逐次収集し、終了時に要約表示する
- 将来の保存要件に備え、バックエンド経由でセッションサマリを保存できる拡張点を残す

## 3. 要件整理

### 3.1 機能要件

- ユーザーは「セッション開始」ボタンで会話セッションを開始できる
- ユーザーはマイク利用を許可し、音声入力できる
- assistant 応答は
  - テキストで画面表示される
  - 音声で再生される
- ユーザーは「セッション終了」ボタンでセッションを終了できる
- セッション終了後、以下を確認できる
  - 開始時刻
  - 終了時刻
  - ユーザー発話の長さ（秒）
  - assistant 音声出力の長さ（秒）
  - `response.done.usage`
  - `input_tokens`
  - `input_token_details.text_tokens`
  - `input_token_details.audio_tokens`
  - `input_token_details.cached_tokens`
  - `cached_tokens_details.text_tokens`
  - `cached_tokens_details.audio_tokens`
  - `output_tokens`
  - `output_token_details.text_tokens`
  - `output_token_details.audio_tokens`
  - `total_tokens`

### 3.2 非機能要件

- API キーはブラウザへ露出しない
- セッション開始から初回応答までを低遅延に保つ
- モバイルブラウザとデスクトップブラウザの主要環境で動作可能とする
- 障害時にユーザーが状態を把握できるエラーメッセージを表示する

## 4. 全体アーキテクチャ

### 4.1 構成

#### フロントエンド

- 添付 HTML を元にした単一ページアプリ
- マイク取得
- セッション開始/終了制御
- OpenAI Realtime との WebRTC 接続
- assistant テキスト表示
- セッションメトリクス集計
- セッションサマリ表示

#### バックエンド

- client secret 発行用 API
- フロントエンド配信用の静的サーバー機能
- 将来拡張用のセッションサマリ保存 API
- ヘルスチェック API

#### OpenAI Realtime API

- ブラウザとの WebRTC セッション終端
- 音声入力処理
- assistant テキスト/音声生成
- `response.done` などのイベント配信

### 4.2 推奨ディレクトリ構成

```text
/
  docs/
    realtime-app-design.md
  frontend/
    public/
    src/
      app/
      components/
      features/session/
      features/realtime/
      styles/
      types/
      utils/
  backend/
    src/
      routes/
      services/
      clients/
      types/
      app.ts
      server.ts
  .env.example
```

## 5. 画面設計

### 5.1 画面一覧

- メイン会話画面
- セッション終了後サマリ表示領域

### 5.1.1 参照スクリーンショットから読み取れる UI 特徴

- 全体はダークテーマ
- 画面は「会話エリア」と「右サイド設定パネル」の 2 カラム構成
- 上部にタイトルバーがあり、左に画面タイトル、右に補助アクションを配置
- 中央の会話エリアは広く余白を取り、会話開始前はプレースホルダ文言を表示
- 右カラムには縦並びの設定フォームを配置
- 画面下部左寄りに、角丸の大きい固定セッションコントロールバーを配置
- 開始ボタン、マイク入力状態、補助デバイス選択が 1 つのバーに集約されている
- 全体の雰囲気は「操作 UI は目立たせるが、会話キャンバスは静かに見せる」方向

### 5.2 メイン会話画面の主要 UI

- ヘッダー
  - アプリ名
  - 接続状態
- 左メインカラム
  - 会話タイムライン
  - 初期プレースホルダ
  - 中央付近のマイクアイコン
- 会話領域
  - ユーザー発話テキスト
  - assistant 応答テキスト
- 右サイドパネル
  - System instructions
  - Voice
  - Automatic turn detection
  - Threshold
  - Prefix padding
  - Silence duration
  - Idle timeout
  - Functions
  - MCP servers
  - Model
  - User transcript model
  - Noise reduction
  - Model configuration
- 下部固定セッションバー
  - セッション開始ボタン
  - セッション終了ボタン
  - マイク状態表示
  - 入力デバイス種別表示
  - 必要なら WebCam 領域はプレースホルダとして残す
- セッション情報表示
  - 開始時刻
  - 経過時間
  - 接続中ステータス
- 終了後サマリモーダルまたは右パネル内固定パネル
  - 必須メトリクス一覧

### 5.2.1 今回アプリ向けの UI 解釈

- 参照スクリーンショット右パネルの各設定項目は、初版では
  - 実際に操作可能な項目
  - 将来拡張向けに見せるのみの項目
  の 2 段階で実装する
- 初版で操作可能にする推奨項目
  - System instructions
  - Voice
  - Automatic turn detection
  - Model
  - User transcript model
  - Noise reduction
- `Functions` と `MCP servers` は初版ではダミーまたは非活性表示としてよい
- `Model configuration` は `max tokens` の簡易切替のみ提供してよい
- セッション終了後サマリは、参照 UI を崩さないため右パネル上部差し替えまたはモーダル表示を推奨する

### 5.3 UI 状態

- 初期状態
  - 開始ボタンのみ活性
  - 会話エリアにはプレースホルダを表示
- 接続中
  - 開始ボタン非活性
  - ローディング表示
- 会話中
  - 終了ボタン活性
  - 音声入力中インジケータ表示
  - 会話タイムラインに逐次発話を表示
- 終了処理中
  - 操作ボタン一時非活性
- 終了済み
  - サマリ表示
  - 再度開始可能

## 6. セッション制御設計

### 6.1 セッション開始

1. ユーザーが開始ボタンを押下
2. フロントエンドがバックエンドへ client secret 発行を要求
3. バックエンドが OpenAI の Realtime session / client secret 発行 API を呼ぶ
4. フロントエンドが `getUserMedia` でマイクストリームを取得
5. フロントエンドが WebRTC PeerConnection を初期化
6. フロントエンドが OpenAI Realtime と接続
7. データチャネルを確立し、イベント受信を開始
8. セッション開始時刻を記録

### 6.2 セッション終了

1. ユーザーが終了ボタンを押下
2. フロントエンドが録音・送信・再生を停止
3. 未処理イベントの反映完了を待つ
4. WebRTC 接続をクローズ
5. 終了時刻を記録
6. 収集済みメトリクスからセッションサマリを生成
7. 画面にサマリを表示

### 6.3 ターン制御

- セッションの開始/終了は必ず UI ボタンで制御する
- 発話区切りは以下のどちらかで制御する
  - 推奨: Realtime API の `semantic_vad` または `server_vad`
  - 代替: 手動コミット方式
- 初版では自然な体験を優先し、発話区切りは VAD を利用する
- ただし「会話セッション自体の開始/終了」と「1 発話の区切り」は別概念として扱う

## 7. フロントエンド設計

### 7.1 採用技術案

- `React + TypeScript + Vite`
- 状態管理は React 標準 hooks を基本とし、必要最小限のローカル state で構成
- 音声/Realtime 関連は独立した feature module に分離

### 7.2 モジュール分割

#### `features/session`

- セッション開始・終了
- セッション状態遷移
- 開始時刻/終了時刻管理
- サマリ作成

#### `features/realtime`

- client secret 取得
- WebRTC 接続初期化
- DataChannel イベント送受信
- assistant 応答テキストの組み立て
- usage イベント収集

#### `features/audio`

- マイク取得
- ローカル音声トラック管理
- リモート音声再生
- 音声長の計測

### 7.3 状態モデル

```ts
type AppStatus =
  | "idle"
  | "starting"
  | "active"
  | "stopping"
  | "stopped"
  | "error";
```

```ts
type SessionMetrics = {
  startedAt: string | null;
  endedAt: string | null;
  userSpeechSeconds: number;
  assistantSpeechSeconds: number;
  responseDoneUsage: RealtimeUsageSummary | null;
  transcriptionUsages: InputTranscriptionUsage[];
};
```

### 7.4 イベント処理方針

- `response.audio_transcript.delta` または相当イベント
  - assistant テキスト表示用に蓄積
- `response.done`
  - usage を最終集計へ反映
- `conversation.item.input_audio_transcription.completed`
  - ユーザー発話テキスト化と転写 usage 取得に利用
- 接続状態イベント
  - UI ステータス更新

## 8. バックエンド設計

### 8.1 採用技術案

- `Node.js + TypeScript + Fastify` または `Express`
- 初版は実装簡潔性を優先し `Express` を推奨

### 8.2 API 一覧

#### `POST /api/realtime/session`

用途:
フロントエンド用 client secret を発行する

リクエスト例:

```json
{
  "sessionConfig": {
    "model": "gpt-realtime-2",
    "voice": "marin"
  }
}
```

レスポンス例:

```json
{
  "clientSecret": "ephemeral_key_or_secret",
  "expiresAt": "2026-06-18T14:00:00.000Z",
  "sessionId": "sess_xxx"
}
```

#### `GET /api/health`

用途:
アプリ稼働確認

#### `POST /api/session-summaries`（将来拡張）

用途:
終了済みセッションのサマリ保存

### 8.3 バックエンド責務

- OpenAI API キー管理
- Realtime セッション作成
- 必要最小限のセッション設定受け渡し
- CORS 制御
- リクエストバリデーション
- エラーハンドリング
- ログ出力

## 9. メトリクス設計

### 9.1 取得対象

終了時に表示するメトリクスは以下。

```ts
type SessionSummary = {
  startedAt: string;
  endedAt: string;
  userSpeechSeconds: number;
  assistantSpeechSeconds: number;
  usage: {
    input_tokens: number;
    input_token_details: {
      text_tokens: number;
      audio_tokens: number;
      cached_tokens: number;
      cached_tokens_details: {
        text_tokens: number;
        audio_tokens: number;
      };
    };
    output_tokens: number;
    output_token_details: {
      text_tokens: number;
      audio_tokens: number;
    };
    total_tokens: number;
  } | null;
};
```

### 9.1.1 サマリ表示レイアウト方針

- 参照スクリーンショットの世界観に合わせ、終了後サマリは以下のどちらかで表示する
  - 右サイドパネルを「Session summary」に切り替える
  - 会話エリア中央にダークモーダルで重ねる
- 推奨は右サイドパネル差し替え方式
- 理由は、設定 UI と結果 UI を同じ情報カラムに収められ、会話キャンバスの見た目を壊しにくいため
- サマリには少なくとも以下の 3 グループを分けて表示する
  - Session timing
  - Audio duration
  - Token usage

### 9.2 集計方法

#### 開始時刻 / 終了時刻

- 開始ボタン押下後、Realtime 接続成立時点を `startedAt` とする
- 終了ボタン押下後、接続クローズ完了時点を `endedAt` とする

#### ユーザー発話の長さ（秒）

- 優先案:
  - ブラウザで取得したマイク入力について、音声トラックが有効だった区間を累積する
- 補助案:
  - VAD イベントまたは転写完了イベント単位の発話時間を記録する
- 実装上は `MediaRecorder` に依存せず、`AudioContext` と発話状態イベントから算出する設計を推奨

#### assistant 音声出力の長さ（秒）

- リモート音声トラック再生時間を計測する
- 初版は以下のいずれかで算出する
  - 再生中フラグの継続時間
  - 受信 PCM 長から秒数換算
- 精度優先なら受信音声チャンク長ベース、実装簡潔性優先なら再生時間ベース

#### `response.done.usage`

- 各 assistant 応答の `response.done` を受信するたびに最新 usage を保存する
- セッション中に複数応答があるため、終了時には全 `response.done.usage` を合算する

#### 入力転写 usage

- `conversation.item.input_audio_transcription.completed` の `usage` は転写課金確認用に保持する
- ただし、終了表示の主表示値は `response.done.usage` を優先する
- 画面上では「参考値」として別欄表示できるよう設計する

### 9.3 usage 集計ルール

- `input_tokens` は全 `response.done.usage.input_tokens` の合計
- `input_token_details.text_tokens` は各応答の合計
- `input_token_details.audio_tokens` は各応答の合計
- `input_token_details.cached_tokens` は各応答の合計
- `cached_tokens_details.text_tokens` は各応答の合計
- `cached_tokens_details.audio_tokens` は各応答の合計
- `output_tokens` は各応答の合計
- `output_token_details.text_tokens` は各応答の合計
- `output_token_details.audio_tokens` は各応答の合計
- `total_tokens` は各応答の合計

## 10. Realtime API 接続設計

### 10.1 接続方式

- ブラウザ -> OpenAI Realtime: WebRTC
- ブラウザ -> バックエンド: HTTPS
- バックエンド -> OpenAI: HTTPS

### 10.2 セッション設定例

```json
{
  "type": "realtime",
  "model": "gpt-realtime-2",
  "instructions": "You are a helpful voice assistant.",
  "audio": {
    "input": {
      "turn_detection": {
        "type": "semantic_vad",
        "create_response": true,
        "interrupt_response": true
      }
    },
    "output": {
      "voice": "marin"
    }
  }
}
```

### 10.3 主要イベント

- クライアント送信
  - セッション初期設定イベント
  - 必要に応じた会話制御イベント
- サーバー受信
  - assistant テキスト差分イベント
  - assistant 音声関連イベント
  - `response.done`
  - 入力転写完了イベント
  - エラーイベント

## 11. エラーハンドリング設計

### 11.1 想定エラー

- マイク権限拒否
- client secret 取得失敗
- WebRTC 接続失敗
- Realtime セッション切断
- OpenAI 側 usage 未返却
- ブラウザ非対応

### 11.2 表示方針

- ユーザー向けには日本語の簡潔なメッセージを表示する
- 開発者向けには詳細ログをコンソールへ出力する
- usage 未返却時は `null` 扱いでサマリ表示を継続する

## 12. セキュリティ設計

- OpenAI API キーはバックエンドの環境変数で管理する
- フロントエンドへは短命な client secret のみ返却する
- CORS は許可オリジンを限定する
- 不要なリクエストボディは受け付けない
- ログに secret や音声実データを出力しない

## 13. ログ・監視設計

- バックエンド
  - セッション作成成功/失敗
  - OpenAI API エラー
  - リクエスト ID
- フロントエンド
  - 接続状態遷移
  - 終了サマリ生成結果
- 本番では外部監視基盤へ転送可能な構成を想定する

## 14. 実装ステップ案

1. バックエンド雛形作成
2. `POST /api/realtime/session` 実装
3. フロントエンドに添付 HTML を移植
4. 開始/終了ボタンの状態制御実装
5. WebRTC 接続実装
6. assistant テキスト表示実装
7. assistant 音声再生実装
8. usage 集計実装
9. セッションサマリ UI 実装
10. 例外系と再接続系の調整

## 15. 今回の実装判断

初版実装では以下を推奨する。

- フロントエンド: `React + TypeScript + Vite`
- バックエンド: `Node.js + TypeScript + Express`
- 接続: `WebRTC`
- 発話区切り: `semantic_vad`
- セッション制御: 開始/終了ボタン
- usage 集計: `response.done` を正本として合算
- UI: 添付スクリーンショットの 2 カラム構成、ダークトーン、下部固定セッションバーを維持しつつコンポーネント化

## 16. 公式ドキュメント上の根拠

- OpenAI はブラウザ・モバイルでは Realtime 接続に WebRTC を推奨している
- ブラウザ接続向けに backend から client secret を払い出す方式が用意されている
- `response.done` に `usage.total_tokens`, `input_tokens`, `output_tokens`, `input_token_details`, `output_token_details` が含まれる
- 入力転写の usage は `conversation.item.input_audio_transcription.completed` で確認できる

参照:

- [Realtime guide](https://developers.openai.com/api/docs/guides/realtime)
- [Realtime WebRTC guide](https://developers.openai.com/api/docs/guides/realtime-webrtc)
- [Realtime WebSocket guide](https://developers.openai.com/api/docs/guides/realtime-websocket)
- [Realtime conversations guide](https://developers.openai.com/api/docs/guides/realtime-conversations)
- [Realtime VAD guide](https://developers.openai.com/api/docs/guides/realtime-vad)
- [Realtime costs guide](https://developers.openai.com/api/docs/guides/realtime-costs)
- [Realtime client secret reference](https://developers.openai.com/api/reference/resources/realtime/subresources/client_secrets)

## 17. 次工程

次はこの設計書をもとに、以下の順で実装へ進む。

1. 添付 HTML をリポジトリへ配置
2. フロントエンド/バックエンドの雛形作成
3. Realtime セッション開始/終了の最小実装
4. usage 集計と終了サマリ表示の実装
