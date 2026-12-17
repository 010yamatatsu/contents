# 変更内容

## 変更したファイル（元のファイルに上書き）
- index.html … 注ぎ演出をWebGLに差し替え／到着シーンに店舗写真（shopImage）対応を追加
- config.js … shopImage の1行を追加

## 追加したファイル
- assets/kotetsu.webp … 到着シーンの店舗写真（約640×600）

## 変更していないもの（今のリポジトリのまま使用）
- assets/ 内のその他のファイル（truck.webp、beer.webp、warehouse-logo.png、gacha-button.jpg、gacha.mp4 など）

## メモ
- shopImage を '' にすると、従来のSVG店舗に戻ります
- 注ぎ演出の調整値は index.html 内の `const POUR={…}` にまとまっています
