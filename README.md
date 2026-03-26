# Gemini 3.1 Flash Live — リアルタイム音声AIデモ

Gemini 3.1 Flash Live APIの主要アップデートを体感できる**多言語対応 音声AIアシスタント**のWebアプリです。

## アーキテクチャ

```mermaid
graph LR
  A["🎙️ ブラウザ<br/>(マイク入力)"] -->|"PCM 16kHz<br/>WebSocket"| B["⚙️ FastAPI<br/>サーバー"]
  B -->|"Gemini Live API"| C["🧠 Gemini 3.1<br/>Flash Live"]
  C -->|"音声レスポンス"| B
  B -->|"PCM 24kHz<br/>WebSocket"| A
```

## 特徴

| 特徴 | 体感方法 |
|------|---------|
| 🎙️ ノイズ環境精度 | 周囲の音がある中で話しかけて認識精度を確認 |
| ⚡ 低遅延対話 | リアルタイムで音声が返ってくること、AIの発話中に割り込み（バージイン）可能 |
| 🧠 指示追従 | システムプロンプトに基づくペルソナが維持されることを確認 |
| 🌍 多言語対応 | 言語セレクターで日本語・英語・中国語・ポルトガル語等を切り替え |

## セットアップ

### 前提条件

- Python 3.12+
- [uv](https://docs.astral.sh/uv/) (Python パッケージマネージャー)
- [Google AI Studio](https://aistudio.google.com/) の API キー

### 1. リポジトリのクローン

```bash
git clone git@github.com:holys519/gemini-3.1-flash-live-demo.git
cd gemini-3.1-flash-live-demo
```

### 2. 依存関係のインストール

```bash
uv sync
```

### 3. 環境変数の設定

```bash
cp .env.example .env
```

`.env` を編集して、API キーを設定してください：

```
GEMINI_API_KEY=your_api_key_here
```

### 4. 起動

```bash
uv run main.py
```

ブラウザで http://localhost:8000 を開いてください。

## ファイル構成

```
├── main.py                    # FastAPI サーバー & WebSocket エンドポイント
├── gemini_live.py             # Gemini Live API ラッパー
├── pyproject.toml             # Python 依存関係
└── frontend/
    ├── index.html             # UI
    ├── style.css              # ダークモード & グラスモーフィズム
    ├── main.js                # アプリケーションロジック
    ├── gemini-client.js       # WebSocket クライアント
    ├── media-handler.js       # 音声キャプチャ & 再生
    └── pcm-processor.js       # AudioWorklet PCM処理
```

## ライセンス

MIT
