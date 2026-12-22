# 酒肴家 吾熊 〜吾輩は熊である〜 吾熊辞典

居酒屋「酒肴家 吾熊」のお客さんが、スマホで日本酒・焼酎・ウイスキーの造りや用語を気軽に知るための小さなサイトです。
このリポジトリの中身は、そのまま公開(GitHub Pages)されます。

## 中身
```
(リポジトリの一番上)
├── app/          全部のお店で共通のアプリ(画面のしくみ・書体・共通の絵)。お店の人は触りません
├── 068710/       吾熊(店番号 068710)
│   ├── index.html   入口(全部のお店で同じ中身。書き換えません)
│   ├── shop.json    店名・ロゴ・背景・Instagram など
│   ├── products.json  お酒の銘柄・味わい
│   ├── lottery.json   今夜の運試し(あみだくじ)
│   ├── guide.json     はじめの説明カード・アンケート・案内
│   ├── drinks.json    お酒の種類(色・グラス)
│   ├── icons.json     項目一覧の丸の絵
│   └── img/           そのお店だけの画像(ロゴ・暖簾など)と、オープニングの動画(opening.mp4)
├── 000000/       ベース(見本)。新しいお店は、このフォルダをコピーして番号を付けます
├── 404.html      無いページを開いたときの案内
├── .nojekyll     ファイルをそのまま公開するための空のファイル
├── robots.txt    検索エンジンに載せないようお願いする設定
└── README.md     このファイル
```
- お店のページ: `https://(ユーザー名).github.io/(リポジトリ名)/068710`(最後の `/` は、あっても無くても開けます)
- お店のフォルダの json・画像・動画を GitHub の画面で書き換えて保存すると、数分で反映されます(ビルドは要りません)。
- 書き間違いがあると、そのお店のページは「ただいま準備中です」になり、下に直す場所が出ます。
  アドレスの最後に `?check` を付けて開くと、確認の一覧が出ます(例: `…/068710/?check`)。
- お店のフォルダに無い json・画像は、ベース(000000)の物を使います。
- 輪の絵・瓶・Instagram のマークなど、全部のお店で共通の絵は app/img/ にあります。共通の絵と同じ名前の画像をお店の img/ に置いても使われません。
  差し替えるときは、別の名前で img/ に上げて、json に書いた名前を書き換えてください(?check で確かめられます)。
- 一番上に、お店の一覧ページはありません。各お店の入口には、検索に載せないための印(noindex)を入れてあります。
  これは「見つかりにくくする」ための設定で、パスワードではありません。URL を知っている人は、だれでも開けます。

手順は、お店の人向けの手順書(docs/お店の手順書.md。作業用のフォルダにあります)をご覧ください。

## 書体のライセンス

app/ の書体(app.css に埋め込んだ字と、app/fonts/ の補いの書体)は Zen Old Mincho です。SIL Open Font License 1.1 で配布されています。全文は次のとおりです。

```
Copyright 2021 The Zen Old Mincho Project Authors (https://github.com/googlefonts/zen-oldmincho)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
