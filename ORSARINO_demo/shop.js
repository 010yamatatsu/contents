/* ======================================================================
   お店の設定ファイル(shop.js)―― 別のお店用に作るときは、このファイルと images/ だけを書き換えます
   (index.html は、さわりません。書き方の手順は README_アレンジ手順.md)

   【書き方の決まり】
   ・window.SHOP = { … }; の中に、項目を書きます。文字は "…" で囲み、項目のあいだは「,」で区切ります
   ・// のあとは、メモ(画面には出ません)。日本語は、そのまま書けます
   ・文言の中の {shop} は、店名(shop.nameKana)に、{owner} は、呼び名(owner.label)に、置きかわります
   ・文言の中の「|」は、折り返してよい位置です
   ・いまのフォントに無い字は、別の書体で出ます。書き換えたら、tools/check_glyphs.py で確かめてください
   ・書き間違い(「,」の抜け、" の閉じ忘れなど)があると、画面に「お店の設定が読み込めませんでした」と出ます

   【項目の一覧】(必須 = 書かないと動かない / 任意 = 省略すると、本体の標準の値)
   version   必須  数字か文字。shop.js や画像を差し替えたら、1つ上げる(画像の古いものが、スマホに残らないように)
   imageDir  任意  画像を置いてある場所。標準は "images/"。画像を index.html と同じ場所に置いたときは ""
   shop      必須  店名など
               name      店名(英字のロゴ名など)。オープニングの店名の位置(いまは出さない設定)に使う
               nameKana  店名のカナ。文言の {shop} に入る(例:「{shop}のワインリスト」)
               title     ブラウザのタブの題名(例:"{shop} ワインリスト")
               sub       店名の下の小さな文字(例:"ITALIAN TRATTORIA")
               show      true / false  オープニングに店名を出すか
               logo      ロゴの画像(images/ のファイル名)。null なら、ロゴの代わりに heading の文字を出す
               heading   オープニングの見出しの文字(ロゴが無いときに出る)
               logoAlt   ロゴの代替テキスト(読み上げ用。目には見えません)
               logoFill  ロゴ(タイトルの位置)の塗り。CSS の色かグラデーション(例:"#e8b77a")。省略すると、薄いベージュ
   owner     必須  呼び名
               label     画面の「店主」の部分(例:"店主" "当店" "ソムリエ")。{owner} に入る
               noteLabel 店主さんの一言(ownerNote)の見出し
               tagline   説明カードの見出し { show:true/false, text:"…" }
   words     任意  お店ごとに言い方が変わる、メニュー名・呼び方
               pickMark   イチオシの印(泡・白・赤ごと。文字1つにすれば、全部同じ)
               byPick     入口の3つ目のカード(おまかせ)の名前 / byPickNote その一言 / tagPick おまかせの条件のタグ
               staff      結果と「このワインについて」の最後の、お声がけの1行("" で出さない)
               list       入口の「一覧から選ぶ」の文言 / listLabel 一覧ボタン(元の流れ)/ listTitle 一覧の見出し(元の流れ)
               listCond   選ぶ画面の「一覧で見る」の文言 / groups 一覧のタブの名前(泡・白・赤・そのほか)
   find      任意  入口の「今の気分で」「お料理から」の選択肢(ワインの find に書く id と合わせる)
               taste  [{ id, label, note, near:{body,fruit}, glass:{color,level} }, …]
               food   [{ id, label, note, icon }, …](icon:fish / meat / cheese / pasta / salad)
   map       任意  産地の小さな地図 { countries:["イタリア"] }(地図の形は、イタリアだけ。ほかの国のお店は [] に)
   photos    任意  店の写真(images/ のファイル名)。下の【画像】
   wines     必須  ワインと料理のデータ。下の【ワインを追加・削除・差し替える】
   config    任意  上級者向け。本体の CONFIG の値を、ここに同じ形で書くと、上書きできます(例:config:{ price:{ currency:"¥" } })
   ====================================================================== */
/* ======================================================================
   お店のデータ ―― ここだけ書き換えれば、ワインと料理を差し替えられます
   (液体の色や光などの 3D の数値は、「種類」を選ぶだけで自動で決まります)
   ======================================================================

   【ワインを追加・削除・差し替える】
   ・下の wines の { … }, を1本分として、コピーして増やす/消す/書き換える(1〜30本。並び順がそのまま①の順番)
   ・1本分の書き方(すべて必須。look と dish.photo だけは省略できます):
       no        番号(1〜)。並び順(スワイプ・一覧)は、書いた順です。no は、画面に番号を出すときだけ使います(CONFIG.ui.select.showNo。初期は出さない)
       find      飲む前の「① 選ぶ」の条件(省略できます)。find:{ taste:["light"], food:["fish","veg"] } の形。どちらも配列で、複数可。先に書いたものほど、強く合う(候補の先頭に来る)
                 使える id は、下の find.taste / find.food に書いたもの。省略したワインは、条件では出ません(一覧には出ます)
       pick      true にすると、「{shop}のイチオシ泡・白・赤」の印(種類ごとの文言)が、選ぶ画面(ワイン名の下)と一覧に出ます(文言は words.pickMark)。店主さんの一言は ownerNote
       id        英数字の短い識別子。ほかのワインと重ならないこと(例:"asti")
       name      ワインの名前。長いときは、「 」(スペース)や「・」で区切ると、折り返しがきれいです(全角 30 字まで)
       meta      産地・品種などの1行(例:"モスカート · ピエモンテ · ネイラーノ")。選ぶ画面・一覧には出ません。「このワインについて」に出ます
       最初に出るワイン  CONFIG.ui.select.first に、番号(no)か id を書きます。省略(null)なら、1番目
       区分   一覧(7本以上)は、上のタブ「泡・白・赤」で切り替えます。type から決まります(spark-* は泡、white-* は白、red-* は赤。ほかの種類は「そのほか」のタブが自動で増えます)
              タブの名前と本数の表示(初期は出さない)は CONFIG.ui.list(groups / showCount)。開くと、いま選んでいるワインのタブが選ばれます。左右キーでも切り替えられます
       造り手  「このワインについて」に、造り手の行は出しません(CONFIG.wineInfo.producer を true にすると、info.producer があるワインだけ出ます)
       料理の写真  dish.photo が null のときは、「このワインについて」に、料理名と合う理由だけが出ます(写真が届いたら、images/ に入れて、photo にファイル名を書きます)
       表示   選ぶ画面・一覧の、ワイン名の下は、初期では何も出さず、ワイン名だけです(読む情報を減らして、迷わず選べるように)。CONFIG.ui.select で切り替えます
                showSub:true  で、meta(産地・品種など)を、ワイン名の下に出します。お店によって、補足を出したいときに
                showType:true で、kind(赤・白・泡)を、ワイン名の下に出します(showSub が true のときは、meta が優先されます)
                「このワインについて」には、どちらの設定でも、品種などの情報が出ます
       kind      ワインの種類。赤・白・泡など、一語(例:"泡")。選ぶ画面(ワイン名の下)と、一覧に出ます。
                 ※ 上の type(液体の種類)とは別の項目です(type は色・光・計算に使う内部の種類のため、表示用に kind を分けました)
                 省略すると、type から決めます(spark-* は泡、white-* と orange は白、red-* は赤、rose はロゼ、fortified は酒精強化)
                 表示は CONFIG.ui.select.showType(初期は false)
       type      液体の種類(下の一覧から1つ)。色・光・濃さ・泡・揺れがこれで決まります
       thirdKind 3つ目の質問の種類。省略すると、種類ごとの標準になります
                   "tannin" 渋み / "acid" 酸味 / "sweet" 甘み
                 そのワインでいちばん印象に残る要素で選びます(甘口なら sweet、赤ワインなら tannin など)
       body      味の評価:1 = 軽やか 〜 5 = 重厚(どっしり)
       fruit     味の評価:1 = すっきり 〜 5 = 果実たっぷり
       third     味の評価:1〜3(thirdKind に合わせて)
                   渋み:1 なめらか / 2 ほどよい / 3 しっかり
                   酸味:1 まろやか / 2 ほどよい / 3 キリッと
                   甘み:1 控えめ / 2 ほどよい / 3 たっぷり
       desc      ③で出す説明。2文以内(目安:全角 60 字まで)
       ownerNote 店主さんからの一言(任意)。結果のすぐ下に「店主より」で出ます。書き方は、下の【店主さんの一言】
       dish      合う一品(「このワインについて」の「合う料理」の行と、その下の「合う理由」の行に出ます)
                   name   料理名(全角 20 字まで)
                   why    ワインに合う理由(1行に収まる、短い1文。全角 21 字まで。CONFIG.sheet.showWhy:false で出しません)
                   photo  料理の写真のキー(下の「画像」を参照。省略すると、写真は出ません)
       look      (省略可)種類の見た目を、このワインだけ変えたいときに書く。例:look:{ dens:1.6 }
                 color=液体の色 [赤,緑,青](各0〜1)/ dens=濃さ(白は0.3〜0.7、赤は1.0〜2.5ほど。大きいほど濃い)。今は、14本とも、濃さの順が見た目で分かるように指定しています
                   color  液体の色 [赤,緑,青](0〜1。リニア値)   light  産地の光の色 [赤,緑,青]
                   dens   濃さ(0.4〜2.2。大きいほど濃い)   bubbles 泡(0 なし / 1 あり)   damp 揺れの収まりやすさ(2〜3.5)
   ・味の評価は、店主さんの感覚で決めてください。お客さんの入力と重ねて、相性度と、「次の一杯」の提案に使います
   ・書き間違い(id の重複、評価の範囲外、種類名の誤りなど)は、起動時にブラウザのコンソールに出ます(画面には出ません)

   【液体の種類 type(下の名前を、そのまま書く)】
       "red-light"    赤(軽め)        "red-full"    赤(濃いめ)
       "white-light"  白(淡い)        "white-full"  白(しっかり)
       "rose"         ロゼ              "spark-white" 泡(白)      "spark-rose" 泡(ロゼ)
       "orange"       オレンジ          "white-sweet" 甘口の白      "fortified"  酒精強化

   【ロゴ】 shop.logo に、images/ のファイル名(透過 PNG か WebP。形だけを使い、色は塗り直します)を書くと、オープニングのタイトルと店名の位置にロゴが出ます
           タイトルの位置は shop.logoFill の色(CSS の色か、グラデーション)、店名の位置は薄いベージュに塗られます。省略すると、文字(「ワイン相性診断」と店名)になります
           差し替えは、images/ のロゴのファイルを入れかえます(ファイル名を変えたら、shop.logo も直す)
           オープニングのロゴの動き(CONFIG.opening.logo):しずくが落ちた時(landAt)から、① 液面のように下から現れる(riseMs)→ ② 金の光が左から右へ一度走る(shineMs)
           → ③ ロゴの色(logoFill)が左から灯る(litMs)。単位はミリ秒。dur の中に収まらないときは自動で縮めます。show:false で動きなし。「動きを減らす」設定では、ふわっと出るだけ
           オープニングには、コンテンツ名(ワイン相性診断)は出しません(お店のPOPに表記するため)

   【画像(店の写真・料理の写真・ラベル・ロゴ)】
   ・画像は、images/ フォルダに、ファイルで置きます。shop.js には、ファイル名(拡張子つき。例:"label01.webp")を書きます
   ・ファイル名は、半角の英数字で。大文字・小文字も区別されます(サーバーによっては、違うと読めません)
   ・一覧表(用途・縦横比・おすすめのサイズ・形式)は、README_アレンジ手順.md にあります。合計 1.5MB 以内がおすすめ
   ・店の写真:photos.opening(オープニングの外観)、photos.openingBlur(同・ぼかし)、photos.bg(①②③の背景・内観のぼかし)。
              写真がないものは、null にすれば使いません
   ・ワインを選ぶ画面(①)の背景写真は、photos.select で変えます(店の写真の中から選びます)
        key    使う写真(list がないときの1枚)。"none" か null にすると、①は②③と同じ背景になります
        list   ワインを切り替えるたびに、順に使う写真。1本ごとに指定したいときは、ワインに bg:"ファイル名" を書く
               (例: { id:"asti", ..., bg:"wallSoft.webp" })。list を空 [] にすると、key の1枚だけを使います
        blur・level(ぼかし・明るさ)も書けます(書かなければ、本体の値 blur:0.12・level:0.34)

   ====================================================================== */

window.SHOP = {
  version:1,   // shop.js や画像を差し替えたら、1つ上げる(2, 3, …)
  imageDir:"images/",   // 画像を置いてある場所。標準は images フォルダ。画像を、index.html と同じ場所に置いたときは "" にする

  shop:{ name:"ORSARINO", nameKana:"オルサリーノ", title:"{shop} ワインリスト", sub:"", show:false, logo:null, heading:"", logoAlt:"",
         logoFill:"linear-gradient(90deg,#0a9a52 0 33.4%,#f6f4ec 33.4% 66.6%,#d8343f 66.6% 100%)" },   // オープニングの店名。title は、ブラウザのタブの題名({shop} は nameKana)。nameKana は、文言の中の {shop} に入るカナの店名(説明カードの見出しなど)。logo は IMAGES のキー(透過 PNG・白)。あれば、タイトル(イタリアの三色)と店名(薄いベージュ)をロゴで出す

  owner:{
    label:"店主",                                  // 画面の「店主」。「当店」「ソムリエ」「お名前」などに変えられる
    noteLabel:"{owner}より",                       // 店主さんの一言(ownerNote)の見出し
    tagline:{ show:true, text:"{shop}のワインリスト" },   // 説明カードの見出し(オン/オフ)
  },

  words:{
    pickMark:{ sparkling:"{shop}のイチオシ泡", white:"{shop}のイチオシ白", red:"{shop}のイチオシ赤" },
    byPick:"{owner}におまかせ", byPickNote:"{shop}のイチオシ", tagPick:"{owner}のイチオシ",
    staff:"気に入ったら、スタッフへ、お声がけください",
    list:"ワインを一覧から選ぶ", listLabel:"ワインを一覧から選ぶ", listTitle:"ワインを選ぶ", listCond:"ワインを一覧で見る",
    groups:{ spark:"泡", white:"白", red:"赤", other:"そのほか" },
  },

  find:{
    taste:[
      { id:"light", label:"すっきり軽やか",   note:"さわやかで、飲みやすい",     near:{ body:1.5, fruit:2.5 }, glass:{ color:"#efe2a2", level:0.32 } },
      { id:"round", label:"まろやか・果実味", note:"やわらかく、果物の香り",     near:{ body:3,   fruit:4 },   glass:{ color:"#d9a441", level:0.52 } },
      { id:"rich",  label:"しっかり濃いめ",   note:"コクがあって、飲みごたえ",   near:{ body:5,   fruit:3 },   glass:{ color:"#7a1428", level:0.74 } },
    ],
    food:[   // icon:料理の絵(fish / meat / cheese / pasta / salad)。2列に並び、5つ目は横いっぱい
      { id:"fish",   label:"魚介",           note:"カルパッチョ", icon:"fish" },
      { id:"meat",   label:"お肉",           note:"ロースト、煮込み", icon:"meat" },
      { id:"cheese", label:"チーズ・生ハム", note:"おつまみにも", icon:"cheese" },
      { id:"pasta",  label:"パスタ・ごはん", note:"クリーム、トマト", icon:"pasta" },
      { id:"veg",    label:"サラダ・前菜",   note:"カプレーゼ、フルーツ", icon:"salad" },
    ],
  },

  map:{ countries:["イタリア"] },

  photos:{ opening:"exterior.webp", openingBlur:"exteriorBlur.webp", bg:"interiorBlur.webp",
           select:{ key:"interiorSoft.webp", list:["interiorSoft.webp", "wallSoft.webp", "exteriorSoft.webp"] } },

  wines:[
    { no:1, id:"asti", regionId:"piedmont", label:{ img:"label01.webp" }, bg:"exteriorSoft.webp", name:"テヌーテ ネイラーノ アスティ", meta:"モスカート · ピエモンテ",
      look:{ color:[0.92,0.82,0.30], dens:0.80 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"spark-white", thirdKind:"sweet", body:1, fruit:5, third:3, find:{ taste:["round","light"], food:["veg"] },
      desc:"マスカットを思わせる香りの、やさしい甘さの泡。お酒が苦手な方にも飲みやすい一杯です。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"フルーツサラダ", why:"ワインの甘さが、果物とよく合います", photo:null },
      info:{ variety:"モスカート・ビアンコ", country:"イタリア", region:"ピエモンテ", producer:"", vintage:"NV", abv:"7.5%", serve:"", notes:"", price:{ glass:null, bottle:4500 } } },
    { no:2, id:"rose-brut", regionId:"veneto", label:{ img:"label02.webp" }, bg:"exteriorSoft.webp", name:"ポルタ モンティカーノロゼエクストラドライ", meta:"ヴェネト",
      look:{ color:[0.93,0.50,0.44], dens:0.55 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"spark-rose", thirdKind:"acid", body:2, fruit:4, third:3, find:{ taste:["round","light"], food:["veg","cheese"] },
      desc:"さくらんぼや赤いベリーを思わせる、ロゼの泡。すっきり辛口で、飲みやすい味わいです。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"カプレーゼ", why:"ベリーの香りが、トマトとチーズに合います", photo:null },
      info:{ variety:"ラボーゾ・ヴェロネーゼ 他", country:"イタリア", region:"ヴェネト", producer:"", vintage:"NV", abv:"11%", serve:"", notes:"", price:{ glass:null, bottle:5000 } } },
    { no:3, id:"prosecco", regionId:"veneto", label:{ img:"label03.webp" }, bg:"exteriorSoft.webp", name:"プロセッコ ブリュットNV", meta:"グレーラ · ヴェネト",
      look:{ color:[0.94,0.88,0.30], dens:0.57 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"spark-white", thirdKind:"acid", body:1, fruit:3, third:2, pick:true, find:{ taste:["light"], food:["fish","veg"] },
      desc:"甘みの少ない、辛口の泡。青りんごのような、軽やかでキレのいい飲み口です。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"カルパッチョ", why:"さっぱりした泡が、お魚の旨みを引き立てます", photo:"dishCarpaccio.webp" },
      info:{ variety:"グレーラ", country:"イタリア", region:"ヴェネト", producer:"", vintage:"NV", abv:"11%", serve:"", notes:"", price:{ glass:null, bottle:5500 } } },
    { no:4, id:"franciacorta", regionId:"lombardy", label:{ img:"label04.webp" }, bg:"exteriorSoft.webp", name:"フランチャコルタ・ドサッジュゼロ・アウデンスNV", meta:"フランチャコルタ · ロンバルディア",
      look:{ color:[0.90,0.74,0.26], dens:1.05 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"spark-white", thirdKind:"acid", body:3, fruit:2, third:3, find:{ taste:["light","round"], food:["fish"] },
      desc:"きめ細かい泡と、コクのある味わいが楽しめる、辛口の泡。特別な日にもおすすめです。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"お魚料理", why:"細かい泡が、お魚をやさしく包みます", photo:"dishFish.webp" },
      info:{ variety:"シャルドネ、ピノ・ビアンコ、ピノ・ネーロ", country:"イタリア", region:"ロンバルディア(フランチャコルタ)", producer:"", vintage:"NV", abv:"12.5%", serve:"", notes:"アウデンス", price:{ glass:null, bottle:8000 } } },
    { no:5, id:"pinotgrigio", regionId:"veneto", label:{ img:"label05.webp" }, bg:"interiorSoft.webp", name:"デッレ ヴェネツィエ ピノグリージョ", meta:"ピノ・グリージョ · ヴェネト",
      look:{ color:[0.95,0.92,0.30], dens:0.40 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"white-light", thirdKind:"acid", body:1, fruit:2, third:2, find:{ taste:["light"], food:["veg","fish"] },
      desc:"すっきり軽やかで、ごくごく飲める白。食前の一杯にもぴったりです。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"フルーツサラダ", why:"軽やかな味わいが、果物を引き立てます", photo:null },
      info:{ variety:"ピノ・グリージョ", country:"イタリア", region:"ヴェネト(ヴェローナ)", producer:"", vintage:"", abv:"12.5%", serve:"", notes:"", price:{ glass:null, bottle:4200 } } },
    { no:6, id:"lugana", regionId:"veneto", label:{ img:"label06.webp" }, bg:"interiorSoft.webp", name:"ルガーナ ラック カヴァルキーナ", meta:"トゥルビアーナ · ヴェネト",
      look:{ color:[0.92,0.84,0.28], dens:0.64 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"white-light", thirdKind:"acid", body:4, fruit:3, third:2, find:{ taste:["rich","round"], food:["cheese","fish"] },
      desc:"レモンやグレープフルーツなど、柑橘の香りがする白。酸味と果実味のバランスがよく、ふくよかで飲みやすい一杯です。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"生ハム", why:"柑橘の香りが、生ハムの塩気をまとめます", photo:null },
      info:{ variety:"トゥルビアーナ(トレッビアーノ・ディ・ルガーナ)", country:"イタリア", region:"ヴェネト(ルガーナ)", producer:"", vintage:"", abv:"13.5%", serve:"", notes:"", price:{ glass:null, bottle:5800 } } },
    { no:7, id:"riesling", regionId:"trentino-south-tyrol", label:{ img:"label07.webp" }, bg:"interiorSoft.webp", name:"リースリング スペリオーレ", meta:"リースリング · アルト・アディジェ",
      look:{ color:[0.90,0.93,0.28], dens:0.47 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"white-light", thirdKind:"acid", body:2, fruit:4, third:3, find:{ taste:["round","light"], food:["fish","veg"] },
      desc:"青りんごや柑橘の香りで、酸味がいきいきとした、すっきり辛口の白。後味がさわやかです。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"カルパッチョ", why:"きれいな酸味が、お魚の旨みをひきしめます", photo:"dishCarpaccio.webp" },
      info:{ variety:"リースリング", country:"イタリア", region:"アルト・アディジェ(イサルコ渓谷)", producer:"", vintage:"", abv:"", serve:"", notes:"", price:{ glass:null, bottle:6000 } } },
    { no:8, id:"salento-chard", regionId:"apulia", label:{ img:"label08.webp" }, bg:"interiorSoft.webp", name:"サレント ビアンコ シャルドネ", meta:"シャルドネ · プーリア",
      look:{ color:[0.86,0.78,0.32], dens:0.97 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"white-full", thirdKind:"acid", body:4, fruit:4, third:2, pick:true, find:{ taste:["round","rich"], food:["pasta","cheese"] },
      desc:"りんごやメロンの果実味に、樽のやさしい香りが加わった白。まろやかで、後味はすっきりしています。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"クリームパスタ", why:"まろやかな樽の香りが、クリームに合います", photo:"dishCream.webp" },
      info:{ variety:"シャルドネ", country:"イタリア", region:"プーリア(サレント)", producer:"", vintage:"", abv:"13%", serve:"", notes:"", price:{ glass:null, bottle:6000 } } },
    { no:9, id:"langhe-chard", regionId:"piedmont", label:{ img:"label09.webp" }, bg:"interiorSoft.webp", name:"ランゲ シャルドネ", meta:"シャルドネ · ピエモンテ",
      look:{ color:[0.86,0.70,0.22], dens:1.18 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"white-full", thirdKind:"acid", body:3, fruit:2, third:3, find:{ taste:["light","round"], food:["pasta"] },
      desc:"バターやバニラを思わせる、コクのある白。ふくよかで、なめらかな口当たりです。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"トリュフ系パスタ", why:"ふくよかな味わいが、トリュフの香りに合います", photo:null },
      info:{ variety:"シャルドネ", country:"イタリア", region:"ピエモンテ(ランゲ)", producer:"", vintage:"", abv:"", serve:"", notes:"", price:{ glass:null, bottle:8500 } } },
    { no:10, id:"sangiovese", regionId:"abruzzo", label:{ img:"label10.webp" }, bg:"wallSoft.webp", name:"ロッカヴェントーゼ サンジョヴェーゼ", meta:"サンジョヴェーゼ · アブルッツォ",
      look:{ color:[0.52,0.05,0.11], dens:1.20 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"red-light", thirdKind:"tannin", body:3, fruit:4, third:1, find:{ taste:["round"], food:["cheese","veg"] },
      desc:"熟したさくらんぼのような香りの、チャーミングな赤。飲みやすく、赤ワインが初めての方にもおすすめです。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"生ハム、クロスティーニ", why:"やわらかな赤が、生ハムの塩気に合います", photo:null },
      info:{ variety:"サンジョヴェーゼ100%", country:"イタリア", region:"アブルッツォ", producer:"", vintage:"", abv:"", serve:"", notes:"", price:{ glass:null, bottle:4000 } } },
    { no:11, id:"pinotnoir", regionId:"veneto", label:{ img:"label11.webp" }, bg:"wallSoft.webp", name:"ジャンニ テッサーリ ピノ・ノワール", meta:"ピノ・ノワール · ヴェネト",
      look:{ color:[0.56,0.08,0.14], dens:0.95 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"red-light", thirdKind:"tannin", body:2, fruit:4, third:1, find:{ taste:["round","light"], food:["pasta","fish"] },
      desc:"赤い果実とすみれの香りがする赤。ジューシーで、バランスのよい味わいです。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"魚介系トマトパスタ", why:"果実味が、トマトと魚介の旨みをつなぎます", photo:"dishSeafood.webp" },
      info:{ variety:"ピノ・ノワール", country:"イタリア", region:"ヴェネト", producer:"", vintage:"", abv:"12%", serve:"", notes:"", price:{ glass:null, bottle:5800 } } },
    { no:12, id:"cabernet", regionId:"tuscany", label:{ img:"label12.webp" }, bg:"wallSoft.webp", name:"“レッチャイア”カベルネ・ソーヴィニヨン", meta:"カベルネ・ソーヴィニヨン · トスカーナ",
      look:{ color:[0.26,0.008,0.05], dens:2.50 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"red-full", thirdKind:"tannin", body:4, fruit:3, third:3, find:{ taste:["rich","round"], food:["meat"] },
      desc:"濃厚で、樽の香りがしっかり。どっしりとした、飲みごたえのある赤です。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"タリアータ、赤身肉", why:"力強い味わいが、赤身肉の旨みに合います", photo:"dishTagliata.webp" },
      info:{ variety:"カベルネ・ソーヴィニヨン", country:"イタリア", region:"トスカーナ(モンテクッコ)", producer:"", vintage:"", abv:"", serve:"", notes:"", price:{ glass:null, bottle:6000 } } },
    { no:13, id:"barbaresco", regionId:"piedmont", label:{ img:"label13.webp" }, bg:"wallSoft.webp", name:"バルバレスコ", meta:"ネッビオーロ · ピエモンテ",
      look:{ color:[0.46,0.05,0.07], dens:1.60 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"red-full", thirdKind:"tannin", body:4, fruit:2, third:3, find:{ taste:["rich","round"], food:["meat"] },
      desc:"熟成による深みがあり、上品でエレガントな赤。香りの余韻を、ゆっくり楽しめます。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"鹿ロースト", why:"熟成の香りが、鹿肉の旨みと響き合います", photo:"dishVenison.webp" },
      info:{ variety:"ネッビオーロ", country:"イタリア", region:"ピエモンテ", producer:"", vintage:"", abv:"", serve:"", notes:"", price:{ glass:null, bottle:8500 } } },
    { no:14, id:"chianti", regionId:"tuscany", label:{ img:"label14.webp" }, bg:"wallSoft.webp", name:"リエチネ キャンティ・クラシコ2021", meta:"サンジョヴェーゼ · トスカーナ",
      look:{ color:[0.38,0.02,0.07], dens:1.95 },   // 液体の色と濃さ(薄い→濃い。light は種類の標準)
      type:"red-full", thirdKind:"tannin", body:3, fruit:4, third:2, pick:true, find:{ taste:["round"], food:["meat","pasta"] },
      desc:"ほどよい渋みのある赤。当店イチオシの一本です。",
      ownerNote:"",     // 店主さんからの一言(任意。空欄なら出ません)
      dish:{ name:"赤ワイン煮込み、ジビエ系", why:"ほどよい渋みが、濃い煮込みに合います", photo:"dishBraised.webp" },
      info:{ variety:"サンジョヴェーゼ100%", country:"イタリア", region:"トスカーナ(ガイオーレ・イン・キャンティ)", producer:"", vintage:"2021", abv:"", serve:"", notes:"", price:{ glass:null, bottle:9000 } } },
  ],

  config:{},
};
