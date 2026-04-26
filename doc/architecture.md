# Galaxy Collision Simulation - アーキテクチャドキュメント

## ディレクトリ構成

```
galaxy-collision-sim/
├── PROMPT.md
├── README.md
├── CONVERSATION.md
├── Dockerfile
├── docker-compose.yml
├── nginx.conf
├── .gitignore
├── doc/
│   └── architecture.md
└── src/
    ├── index.html
    ├── styles.css
    ├── app.js
    ├── summary.html
    └── narration-script.json
```

## 使用ライブラリ一覧

| ライブラリ | バージョン | 用途 |
|-----------|-----------|------|
| なし（Vanilla JavaScript） | - | Canvas描画、物理更新、UI更新 |
| nginx | alpine | 静的ファイル配信 |

## コンテナレベルのデータフロー

```mermaid
flowchart LR
    subgraph Host["ホストマシン"]
        Browser["ブラウザ"]
    end

    subgraph Container["Docker Container"]
        Nginx["nginx:alpine\nPort 80"]
        Static["/usr/share/nginx/html\nHTML/CSS/JS"]
    end

    Browser -->|"HTTP :8887"| Nginx
    Nginx --> Static
    Static -->|"index.html / summary.html"| Browser
```

## モジュールレベルのデータフロー

```mermaid
flowchart TB
    subgraph Input["Interaction"]
        Pointer["Pointer Events\nTap / Drag / Double Click"]
    end

    subgraph Simulation["Simulation Core"]
        Cores["Galaxy Cores\nposition / velocity / mass"]
        Stars["Star Buffer\nFloat32Array"]
        Physics["Gravity Approximation\ncore pull + tidal rotation"]
        Camera["Camera Controller\nAuto / Free"]
    end

    subgraph Render["Render Layer"]
        Canvas["Canvas 2D"]
        Trails["Fade Trails"]
        Glow["Core Glow / Quasar Pulse"]
        HUD["HUD Counters"]
    end

    Pointer --> Camera
    Pointer -->|"double click"| Stars
    Cores --> Physics
    Stars --> Physics
    Physics --> Cores
    Physics --> Stars
    Cores --> Camera
    Camera --> Canvas
    Stars --> Trails
    Cores --> Glow
    Physics --> HUD
    Trails --> Canvas
    Glow --> Canvas
    HUD --> Canvas
```

## 実装メモ

粒子同士の全相互作用は数万粒子では負荷が大きいため、2つの銀河コアからの重力、ソフトニング、潮汐回転、減衰で衝突時の潮汐尾と合体の見た目を作る。星の軌跡は個別履歴ではなく、Canvas全体を半透明黒で塗り重ねるフェード方式にして、メモリと描画コストを抑える。
