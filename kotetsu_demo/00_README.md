# 謎肉Stylebook 段階G 添付セット

## 段階Gで使うもの
- 01_nazoniku-v13.html … 添付する（最新版）
- 02_stage-g-prompt.md … 「共通の前置き」のあとに貼る
- 共通の前置き … このセットには入っていません（これまでの段階で使ったものをそのまま使います）

## 3d-material-fixed（段階Gには添付しません。GitHubに置くとき用）
- horumon-map.js … 「部位が選ばれた」通知が4回重なっていたのを、1回分に直したもの
- theme.json … 黒板の配色にしたもの
- data.json … 元のまま
これらを、素材フォルダ horumon-map/ の同名ファイルと入れ替えます。
horumon-map-3d.js（1.3MB）と fallback/ の画像は、素材フォルダのものをそのまま使います（このセットには入っていません）。
source/src/horumon-map.js にも、同じ horumon-map.js を入れておくと、あとで作り直すときに安心です。

## GitHubに置くときの形（まだ先で大丈夫です）
リポジトリ/
├ index.html            ← 最後の版（今は v13。ファイル名を index.html に変える）
├ images/               ← 肉の写真（後で）
└ horumon-map/          ← 素材フォルダの中身。上の3ファイルを入れ替えたもの

## 注意
- 作業用チャットのプレビューでは、3Dは表示されません（正常です）
- 確認用パネル（SHOW_FX_PANEL）は、まだ true です。公開前の段階Hで false にします
- 無料のGitHub Pagesは、リポジトリが公開になります。【要確認】の文字は、公開前に消します
