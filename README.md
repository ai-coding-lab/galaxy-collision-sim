# Galaxy Collision Simulation

2つの渦巻き銀河が接近し、重力で星の軌跡を引き伸ばしながら合体していく縦長Canvasシミュレーションです。YouTubeショート向けに、漆黒背景、ネオン粒子、HUD、30秒ループの自動カメラを備えています。

## Features

- 22,000個の星をCanvas 2Dで描画
- 2つの銀河コアによる近似重力シミュレーション
- フェード式の星雲トレイルとクエーサーフラッシュ
- 経過時間、中心質量、衝突カウント、FPSのHUD表示
- タップまたはクリックでオートカメラと自由視点を切り替え

## Quick Start

```bash
docker compose up -d
```

ブラウザで http://localhost:8887 を開きます。

## Controls

- 画面タップ / クリック: Auto / Free camera切り替え
- Free camera中にドラッグ: カメラ移動
- ダブルタップ / ダブルクリック: シミュレーション再生成

## License

MIT
