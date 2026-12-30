# 作っていないもの

> For the English version, see [../en/known-issues.md](../en/known-issues.md).

このシミュレーターは画面遷移と操作手順を確かめるためのもので、実機の機能そのものは持たない。
ここには、実機にある機能のうちこのシミュレーターの対象から外したものと、実機にも無いために
このシミュレーターも持たないものを挙げる。画面の一覧と実装状況は [screen-inventory.md](screen-inventory.md) が正。

## 画面

| 実機の画面 | このシミュレーターでの扱い | 理由 |
| --- | --- | --- |
| CH SETTING の Icon 選択 | CH SETTING の Icon の箱はチャンネルカラーの四角を置く。選択画面は開かない | アイコンの絵は再現が難しいため描かない |
| Simple Mode 全体 (Setup Assistant、ユースケース選択、Simple の HOME とチャンネルビュー) | Operation Mode に Simple Mode のカードは並ぶが、選べない項目として描く | このシミュレーターの範囲外 |
| Cubase シリーズ専用画面 (Input settings / Hardware settings / MixKey channel editor) | 画面自体が無い | このシミュレーターの範囲外 |
| Initialize All Memories / Initialize Current Memories (初期化) | 初期化画面は無い。画面外の Device メニューの [Initialize All Memories] は現在値とシーンメモリーを初期化し、[Initialize Current Memories] は現在値を初期化してシーンメモリーを残す。どちらも microSD カードはそのまま残す | このシミュレーターの範囲外 |

## コントロール

| 実機のコントロール | このシミュレーターでの扱い | 理由 |
| --- | --- | --- |
| [AUTO] (チャンネルビューのヘッドアンプ) | 実機と同じ位置に描くが、押せない | 入切の設定ではなくオートゲインを走らせるボタンで、走らせる相手が無い |
| [Auto Gain] (INPUT 画面) | 同上 | 同上 |
| LANGUAGE の 日本語 / 簡体中文 | 選べない項目として描く | 画面の文言が英語しか無い |
| EFFECT TYPE のエフェクトの絵 | ボタンにはエフェクトの名前だけを置く | エフェクトの絵は再現が難しいため描かない |

## 動くが、実機と同じ働きはしないもの

- **音声を扱わない。** メーターは入力ソースごとの合成信号を、実機と同じ経路と法則で運んだ値を読む
  (screen-inventory.md「メーターが読む信号」)。A.Gain を +44 dB まで上げると入力がクリップし始め、
  Clip Safe はそれを見て作動する (screen-inventory.md「チャンネルビューのヘッドアンプ」)。録音したファイルは
  長さと大きさを持つだけで、音は入らない。
- **Clip Safe の下げ始め。** 実機は、手を叩いてクリップさせたとき、最後のクリップからではなく、大きな音が
  終わってから 0.5〜1.5 秒で入力を下げ始めた (URX44V で
  実機確認)。このシミュレーターはクリップを読み取った直後から下げる。
- **M.B.Comp の 1-knob は行を預かるだけ。** 切から入にすると、帯域ごとの Attack と [Bypass]、Release、
  2 つの Xover、Out Gain をエフェクトの初めの値に戻し、1-knob Level を 0 にする (URX44V で実機確認)。
  入のあいだ、帯域の Threshold / Ratio / Gain / Attack と Release と 2 つの Xover と Out Gain は、実機と
  同じく読みだけを残して操作を受けず ([Bypass] はページから消える)。ただし 1-knob Level に合わせて
  値を計算し直さない。
- **SSMCS の Morphing と Sweet Spot Data は自分の値だけを動かす。** 実機はどちらを動かしても
  ストリップの連続値 (コンプの Attack / Release / Ratio / Knee、サイドチェーンの Q / Freq. /
  Gain、EQ 3 バンドの Freq. / Gain と MID の Q、Out Gain) を計算し直すが、計算式は
  分かっていない。シミュレーターではこれらの値を変えず、実機で再計算した後と同じように
  各項目を手動で調整できる。初期値には、値が分かっている唯一の設定 `01 Basic` を使う。
- **microSD のカードの抜き差し、名前の長さ、満杯のときの録音と保存。**
  カードは画面の中で抜き差しする。取り出しボタンは実機と同じ問いを出し、その [OK] で実機と同じ
  `Now you may safely remove the microSD card.` を出す。実機のこのダイアログは
  数秒で自ら閉じ、[OK] に触れても何も起きない (カードが抜かれたことは本体が検出する)。このシミュレーターは
  ダイアログを閉じずに待ち、その [OK] でカードを抜いたことにする。カードが無い microSD のトップで
  `Not inserted microSD card` に触れると、このシミュレーター独自の `Simulate inserting the microSD card?`
  ([Cancel] / [OK]) を出し、[OK] で同じカードを入れ直したことにする。
  実機の [Rename] は 255 文字前後まで打て、長い名前は保存しない (どの長さから保存しなくなるかは実機で確かめていない)。
  [New folder] は 255 文字を超えて打て、切り詰めた名前でフォルダーを作る。このシミュレーターは [Rename] を 255 文字から
  拡張子の文字数を引いた長さ (`.urxf` は 250、`.wav` は 251)、[New folder] を 255 文字で止め、それを超えるキーは名前を変えない。
  録音中にカードの空きを使い切ったとき、また空きの無いカードで [●] を押したときに
  実機が何をするかは、実機で確かめていない。このシミュレーターは空きを使い切った時点で何も出さずに録音を止め、テイクを空きに
  収める。今の [Track Count] と周波数で録音 1 秒分の空きが無いときは、[●] を押しても何もしない。
  設定ファイル 1 件分の空きが無いカードへの新しい名前の [Save as] と、そこにある設定ファイルへの上書きで実機が何をするかも、
  実機で確かめていない。このシミュレーターは何も出さずに新しい設定ファイルを書かず、カードにある設定ファイルへの上書きは書く。
- **COMP の 1-knob も行を預かるだけ。** 実機は入にすると Threshold を 0 dB、Ratio を 1.00:1、Gain を 0 dB、
  Attack を 24.87 ms、Release を 295.5 ms、Knee を Medium、Auto Makeup を切、Level を 0 にし、入のあいだ
  Level から Threshold / Ratio / Gain を計算し直す。Knee・Attack・Release は Level に従わず、切にしてもこれらの行はどれも動かない (URX44V で
  実機確認)。計算式は分かっていない。シミュレーターでも実機と同じく、ほかの行は操作できない。
  切から入にすると、Attack・Release・Auto Makeup・Level は実機と同じ値にし、Threshold・Ratio・Gain・Knee
  はそのままにする。
- **1-knob EQ の Intensity の 0.1 dB。** 実機は 1-knob を入れたときのゲインに Level / 50 を掛けて 0.1 dB に揃えるが、
  一部の基準と Level の組でそれより 0.1 dB 高い値を出す (基準 +12.3 dB の Level 1・14・27・38% で 0.3 / 3.5 / 6.7 / 9.4 dB。
  読む時刻にも Level を動かす向きにもよらない。URX44V で実機確認)。どの組で起きるかの規則は分かっていないので、
  このシミュレーターは式どおりの値にする。
- **COMP の Auto Makeup は Gain を預かるだけ。** 入にすると Gain の区画は読み出すだけになるが、
  実機が算出する値は分かっていないので、表示は入にする前の値のまま。
- **Lead と Drive の Master はいちばん下で無音にするだけ。** 実機は出荷時より下げた Master でも出力を下げ、その量は
  入力の大きさとトーンかノイズかで変わる (目盛りの 4 分の 1 で 0〜10 dB。URX44V で実機確認)。このシミュレーターは
  いちばん下を除くどの Master でも、出力をエフェクトの表のままにする。
- **HOME のスワイプは勢いによらず 1 バンク進む。** 実機は画面の半分ほどの穏やかなスワイプで 1 バンク進み、画面全体ほどの
  勢いのあるスワイプでは CH 1 - 4 から FX 1 - 2 へ、FX 1 - 2 から CH 1 - 4 へ進んだ (URX44V で実機確認)。
  このシミュレーターはスワイプ 1 回で 1 バンク進み、INPUT 側の最初と最後のバンクで止まるのは実機と同じ。
- **GATE は開閉に時間をかけない。** Attack / Hold / Decay は値として持つだけで、入力がしきい値以下になるとすぐに
  RANGE まで閉じ、上回るとすぐに開く。チャンネルビューの GATE のランプのうち、開閉の途中を示す中央の黄は点かない。
- **CONSOLE LOCK のパスワードは、その回の間だけ残る。** このシミュレーターは、ブラウザーの保存領域にパスワードを
  書かないために、ページを読み込み直すまでしかパスワードを持たない。実機が電源を入れ直しても持つかは確かめていない。
- **SETUP の [Software Integration] は開いて操作できる。** 実機では、microSD の再生の有無によらず使えないボタンの面で、
  押しても何もしない (URX44V・System ファームウェア 1.3.1.0 で実機確認)。このシミュレーターは画面を撮れるように
  通常の面のまま SOFTWARE INTEGRATION を開き、マウスを重ねると `Not available on the unit; left usable here for screenshots.`
  のツールチップを出す。埋め込み先のページが DAW の有無 (`setup.integration.daw`) を渡したときは、本体と同じ面に従う
  ([device-integration.md](device-integration.md)「別のページへの埋め込み」)。
- **時計は実機と同じく都市ごとにどの年も同じ時差で進み、SAVE/LOAD の一覧の時刻を 24 時間で出すが、2000〜2099 年の外では実機と違う年を出す。**
  時計は実機と同じく、[Time Zone] の都市ごとに
  UTC との時差を 1 つだけ持ち、一年を通しても、どの年でも同じ時差で表示し、夏時間に切り替わらない (9 月に Tokyo の 21:15 が
  London では 12:15、実機で確認済み)。Samoa は UTC より 11 時間遅れていた 2011 年も 2012 年と同じく 13 時間進み、Volgograd は
  4 時間進んでいた 2019 年も 3 時間進み、Tokyo は 2099 年 12 月 31 日 23:59 にも 9 時間進む (URX44V で実機確認)。このシミュレーターは各都市に 2026 年の標準時を
  持たせるので、夏時間の期間中は、夏時間を持つ地域のコンピューターの時計と 1 時間ずれる。このうち実機で確かめたのは
  Tokyo・London・Samoa・Volgograd の時差で、他の都市の時差は実機で確かめていないため、2010〜2026 年に標準時が変わった
  他の都市では実機の時差と違う可能性がある。実機は 2099 年 12 月 31 日が終わる
  0 時 (2100 年 1 月 1 日 0 時) を越えると、DATE / TIME の画面の日付を 2099 年 12 月 31 日のまま時刻だけを進め、[Date/Time] の
  ダイアログは 2100 年 1 月 1 日で開く。2000 年 1 月 1 日になって間もなく [Time Zone] を西の都市へ替えると、画面はしばらく
  2001 年 1 月 1 日を出し、その後 2000 年 12 月 31 日を出す。このシミュレーターは画面にもダイアログにも時計が進んだ先の年を
  そのまま出す (2100 年 1 月 1 日、1999 年 12 月 31 日)。
  ユーザーガイドは「Date/Time menu」で [Display Format] の Time ボタンを
  「Selects the display format for the time.」とするが、実機の SAVE/LOAD の `Date/Time` 欄は、日付が Date の書式に
  従う一方で、時刻は Time を 12h にしても 24 時間で出る。このシミュレーターもその欄の時刻を 24 時間で出す。

## 実機にも無いもの

実機が持たない働きは、このシミュレーターも持たない。

- **+48V と HI-Z の排他。** ユーザーガイドは INPUT 画面の [+48V] の説明で「The phantom power supply
  and HI-Z cannot be turned on at the same time.」とするが、実機は [+48V] を入れたまま [HI-Z] を押しても、
  [HI-Z] を入れたまま [+48V] を押しても、[+48V] と [HI-Z] がどちらも入になる (URX44V と
  URX22 で実機確認)。このシミュレーターも 2 つを同時に入れられる。
- **USB Storage Mode 中のメニューの制限。** ユーザーガイドは「USB Storage Mode button」の NOTE で「You cannot access any
  other menus from this product while USB Storage Mode is on.」とするが、実機はモードを入れたまま HOME を押すと HOME 画面へ
  移り、SETUP・MONITOR・チャンネルの画面も開く (URX44V で実機確認)。このシミュレーターも移動を制限しない。
  microSD 画面の [Recorder]・[Save/Load]・[Tools] はモードのあいだ使えない (p083-1)。
- **ステレオリンクしたチャンネルのステレオの LEVEL メーター。** ユーザーガイドは p102 の LEVEL meter の説明で「Stereo
  channels and channels that are stereo-linked are shown with a stereo meter.」とするが、実機はステレオリンクした
  ペアのチャンネルを選んでも、チャンネルビューのメインエリアの LEVEL メーターは 1 本で、HOME もチャンネルごとに 1 本
  (URX44V で実機確認)。このシミュレーターもそこは 1 本で描く。

## 実機へは書かない

シミュレーターは実機のプロトコルを持たない。パスと実機のアドレスの対応表 (`BindingTable`) は
空の状態で配布され、束縛されていないパスへの書き込みは拒否される。詳細は
[architecture.md](architecture.md)「パラメーターのアドレス指定」にある。
