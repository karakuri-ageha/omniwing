## 技術・通信情報

本ページでは、『万世ノ鳥』の一般公開資料を閲覧するための技術、外部ライブラリ、配信サービス、通信とデータの取り扱いを説明します。利用条件を定める[利用ガイドライン](../../GUIDELINES.md)とは独立した技術情報であり、利用ガイドラインの内容を追加・変更するものではありません。

| 項目 | 内容 |
| --- | --- |
| 対象 | 万世ノ鳥の一般公開サイトおよび資料閲覧支援システム |
| 公開方式 | GitHub Pagesによる静的サイト配信 |
| 情報確認日 | 2026年12月19日（日本時間） |

### 1. 基本方針

資料を閲覧するために使用する技術と通信を、閲覧者が確認できる形で明示します。資料の閲覧・検索・参照を行うために、独自のサーバー型検索サービス、会員登録、利用報告、外部AIへの問い合わせを必要とする構成は採用していません。

自作の閲覧支援機能による処理と、資料の配信を担うサービスや外部ライブラリに伴う通信は区別します。静的サイトとして動作することは、閲覧時のネットワーク通信が一切発生しないことを意味しません。

### 2. 使用技術

#### 2.1 閲覧時に使用する技術

| 技術・サービス | 用途・使用情報 |
| --- | --- |
| HTML（HTML Living Standard） | 文書の構造、見出し、表、リンク等の表示 |
| CSS | 共通レイアウト、表示様式、画面幅に応じた表示調整。システムフォントを使用し、外部Webフォントの読み込みは実装していない |
| JavaScript（ECMAScript） | ブラウザ標準機能によるメニュー、ページ内目次、全文検索、リンクプレビュー |
| JSON | 資料本文・見出し・参照先を収録した静的検索索引 |
| SVG | Mermaidによってブラウザ上で生成する図解の表示 |
| Mermaid 12.4.1 | 図解の描画。外部CDNであるjsDelivrから取得 |
| GitHub Pages | HTML、CSS、JavaScript、JSON、図版等の静的配信 |

#### 2.2 資料の生成・検証時に使用する技術

| 技術 | 用途・バージョン情報 |
| --- | --- |
| Markdown | 設定資料・文書の原本の記述形式 |
| Jekyll | Markdown等から静的サイトを生成。GitHub Pagesの公式依存バージョン一覧では3.10.0 |
| Liquid | 共通レイアウトやメニュー等のテンプレート処理。同一覧では4.0.4 |
| Kramdown / kramdown-parser-gfm | MarkdownのHTML変換。同一覧では2.4.0 / 1.1.0 |
| Sass（SCSS） / jekyll-sass-converter | `assets/css/style.scss` とSlateのスタイルをCSSに変換。同一覧ではRuby Sass 3.7.4 / jekyll-sass-converter 1.5.2。閲覧時にSassを実行しない |
| Slate 0.2.0 | Jekyllテーマ。基礎となるCSS・画像等を生成時に取り込む |
| jekyll-remote-theme | Slateテーマの取得。同一覧では0.4.3 |
| jekyll-readme-index / jekyll-relative-links / jekyll-optional-front-matter | READMEの索引ページ化、Markdown間の相対リンク変換、フロントマターのないMarkdownの扱い。同一覧では0.3.0 / 0.6.1 / 0.3.2 |
| その他の主要なGitHub Pages標準プラグイン | jekyll-default-layout（0.1.5）、jekyll-titles-from-headings（0.5.3）、jekyll-github-metadata（2.16.1）。既定のレイアウト、見出し由来のページタイトル、リポジトリ情報等を扱う |
| Ruby / Bundler | Jekyllの実行・生成時の依存関係管理。公式依存バージョン一覧上のRubyは3.3.4。Bundlerの使用版は生成環境に依存 |
| Python 3 | 生成済みHTMLからの静的検索索引の作成・照合。標準ライブラリを使用 |
| Node.js | 資料閲覧支援システムの検証等。閲覧者側では不要 |

Jekyll等の生成時のバージョンは、[GitHub Pagesの公式依存バージョン一覧](https://pages.github.com/versions/)を参照したものです。実際の生成環境やサービスの更新によって異なる場合があります。SlateとMermaidの記載バージョンは本資料で指定しているものです。GitHub Pagesが標準で有効にするプラグインの一覧は[GitHub PagesとJekyllについて](https://docs.github.com/ja/pages/setting-up-a-github-pages-site-with-jekyll/about-github-pages-and-jekyll)を参照してください。上記は本資料の生成に関係する主な技術を示したもので、標準有効プラグインや間接依存関係は公式資料で確認できます。

テーマや生成用の依存関係等の取得は資料を生成・検証する際の処理であり、閲覧者のブラウザでRuby、Bundler、Python、Node.js等を実行する必要はありません。

### 3. 独自閲覧システム

万世ノ鳥 資料閲覧支援システム（Omniwing Document Navigator、略称ODN）は、資料内の情報を探し、関連する記述を参照しやすくするための独自の閲覧支援システムです。

| 機能 | 処理内容 |
| --- | --- |
| メニュー | 部・章・分冊・付録等を階層表示し、現在のページを示す |
| このページの目次 | 表示中のページの見出し・アンカーをもとに目次を作成し、閲覧位置を示す |
| 全文検索 | 生成済みの静的索引をブラウザ内で照合し、検索結果・一致箇所・本文抜粋を表示する |
| リンクプレビュー | 同じ静的索引から関連資料の見出しと本文抜粋を表示する。リンク先ページを自動取得する仕組みではない |
| レスポンシブ表示 | 画面幅や操作環境に応じてメニュー、目次、プレビューの表示方法を調整する |

ODNの自作機能は、ブラウザ標準のHTML・CSS・JavaScriptと静的JSONを使用します。これらの機能のために新規の外部JavaScriptライブラリ、第三者の検索API、サーバー側の検索処理、AIによる生成・要約を使用していません。

### 4. 外部ライブラリと外部CDN

本資料では、生命活動や生態体系などの図解にMermaidを使用しています。

| 項目 | 内容 |
| --- | --- |
| 名称・バージョン | Mermaid 12.4.1 |
| 使用目的 | フローチャート等の図解をブラウザ上でSVGに変換して表示 |
| ライセンス | MIT |
| 配布元 | jsDelivr（外部CDN） |
| 自動通信先 | cdn.jsdelivr.net |
| 本体取得先 | `https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs` |
| 取得条件 | Mermaidのコードブロックが存在するページに限り、必要なモジュールを読み込む |
| 取得方法 | ESモジュールの動的importによるクロスオリジンのHTTP GET。通常はリクエスト本文を送信せず、クロスオリジンのCookie等の認証情報を送る指定もしていない |
| 取得する情報 | Mermaid本体および図解描画に必要な依存JavaScriptモジュール（フローチャート、レイアウト用ELK等） |

Mermaidを含まないページでは、この読み込み処理を実行しません。図解の原文はページ内のコードブロックから読み取り、ブラウザ内で描画します。描画時はMermaidのsecurityLevelをstrictに設定しますが、この設定は通信を遮断するものではありません。本資料の自作処理は、図解原文・検索語・閲覧履歴をCDNのライブラリ取得URLやリクエスト本文に含めません。ただし、外部から取得したJavaScriptをページ内で実行するため、第三者ライブラリ自体の動作や将来の変更まで通信がないと保証するものではありません。

CDNのモジュール取得はHTTP GETであり、取得先URL、接続元IPアドレス、ブラウザの種類等の通常の通信情報と、CORSによるOrigin（接続元のオリジン）ヘッダーが伴います。通信時刻等は配信事業者側でも記録される場合があります。クロスオリジンのESモジュール取得では、認証情報を含める設定をしていないため、通常はCDN宛てのCookie等の認証情報を送信しません。

本資料の共通HTMLには、外部リソースの読み込みより前に参照元情報を送信しない方針（referrer: no-referrer）を設定します。対応するブラウザでは、文書の参照元方針に従うリクエストにReferer（参照元情報）が含まれません。一方、本資料のCDNへのGET・CORS通信におけるOriginの送信はこの方針で抑制されません。Originは通常、スキーム・ホスト・ポートからなる接続元情報であり、参照元ページのパスやクエリは含めません。Cookieの取り扱いは参照元方針とは別の認証情報設定等に従います。配信サービス・外部モジュールやブラウザの挙動による差異があり、外部JavaScriptが独自に行う通信まで制御するものではありません。

Mermaidを取得・実行できない場合は、図解の元となるコードを残す設計です。資料本文の閲覧やODNの自作閲覧機能はMermaidに依存しません。

### 5. 機能別の通信内容

ここでいう同一オリジンとは、閲覧中のサイトと同じスキーム・ホスト・ポートのことを指します。

| 機能・操作 | 通信先・発生条件 | 送信する情報 | 受信する情報・処理 |
| --- | --- | --- | --- |
| 資料の通常閲覧 | GitHub Pages（同一オリジン）。ページや図版の表示時 | リソースの取得を求めるHTTPリクエスト、通常の通信情報 | HTML、CSS、JavaScript、PNG等 |
| メニュー・ページ内目次・画面幅への対応 | 機能固有の追加通信なし | なし | 表示中のHTML、見出し、画面幅等をブラウザ内で処理 |
| 全文検索 | 同一オリジン。索引を必要としたとき | 固定の索引URLへのGET。検索語をURL・本文に含めない | `assets/data/document-index.json`。検索・順位付け・抜粋をブラウザ内で処理 |
| リンクプレビュー | 同一オリジン。索引を必要としたとき | 検索と同じ索引URLへのGET。プレビュー対象・選択した節の本文を送信しない | 同一索引の見出し・本文抜粋。取得済み索引を共用 |
| Mermaidの図解 | jsDelivr。対象のコードブロックが存在するページの表示時 | モジュール取得のHTTP GET、通常の通信情報、Origin等。通常はリクエスト本文・クロスオリジンのCookieなし | Mermaid本体・依存モジュール。ブラウザ上でSVGを生成 |
| 資料内リンクの選択 | 同一オリジン。利用者が選択した時 | 遷移先のページURLへの通常のナビゲーション | 遷移先の資料・関連資産 |
| 外部リンクの選択 | 利用者が選択した外部サイト | 遷移先への通常のHTTPリクエスト、ブラウザの設定に応じた通信情報 | 遷移先のページ等 |

検索およびリンクプレビューは同一の静的索引を使います。一度取得に成功すれば、そのページのメモリ上で再利用し、検索やプレビューのたびに再取得する必要はありません。別のページへの移動や再読み込み、取得に失敗した際の再試行はこの限りではありません。

### 6. データの取り扱い

| 項目 | 本資料の自作閲覧システムにおける取り扱い |
| --- | --- |
| 検索語 | ブラウザ内で処理し、検索API、第三者サービス、アクセス解析サービス等に送信しない |
| 検索・プレビュー履歴 | 履歴を専用に記録・送信したり、利用者別に蓄積したりする機能は実装していない |
| 静的索引 | 公開対象の資料本文から生成。利用者による検索語・履歴を収録しない |
| 参照元情報（Referer） | 共通HTMLのno-referrer方針で文書からの送信を抑制する。Originや接続元IPアドレス、第三者サービスが独自に行う通信・データ処理まで遮断するものではない |
| Cookie | ODN独自のCookieを作成・利用する処理は実装していない。同一オリジンへの通常のリクエストにブラウザがCookieを伴わせる場合がある。Mermaidのクロスオリジンモジュール取得は通常Cookie等の認証情報を送信しない（4節） |
| ブラウザストレージ | localStorage、sessionStorage、IndexedDB等を用いたODN独自の書き込み・履歴保持処理は実装していない |
| キャッシュ | 取得済み索引をページのメモリ内で共用。HTTPキャッシュ等はブラウザと配信サービスの設定に従う |
| アクセス解析・広告 | サイト設定ではGoogle Analytics等のアクセス解析を有効化しておらず、自作コードにアクセス解析・広告配信処理を実装していない |
| 個人情報の入力 | ODNの利用にアカウント登録や個人情報の入力を必要としない。検索欄は資料内検索用である |

上記は本資料の自作実装に関する説明です。ブラウザ自体による閲覧履歴・入力補完・セッション復元、拡張機能、配信・CDN事業者の通信ログやCookie等の取り扱いまで制御するものではありません。第三者サービスによるデータの処理については8節もご参照ください。

### 7. 配信範囲

一般公開サイトでは、承認された資料とその閲覧に必要な静的資産を配信します。GitHub PagesのJekyllによる生成では、HTMLに加え公開対象として承認されたMarkdown原本も取得可能な形で配信される構成です。検索索引は公開対象の生成済みHTMLから作成します。

| 分類 | 内容 |
| --- | --- |
| 公開資料 | 資料全体の目次、第0部の各文書、本編、付録のHTMLおよび公開対象のMarkdown原本 |
| 図版 | 公開された正式採用図版・参考図版 |
| 表示用資産 | 生成済みHTML・CSS・ローカル画像・自作JavaScript |
| 検索・プレビュー用資産 | 公開資料から生成した静的検索索引JSON |

検索索引は公開資料を参照しやすくするための資産であり、利用者の個人情報や利用記録を収録するものではありません。一般公開の対象となっていない資料を検索・プレビューするための索引ではありません。

### 8. 外部サービスと通信情報

| サービス | 用途 | データの取り扱い・公式情報 |
| --- | --- | --- |
| GitHub Pages | 一般公開サイトの配信 | GitHubの公式説明により、Pages閲覧時の接続元IPアドレスはセキュリティ目的で記録・保存される。詳細は[GitHub Pagesの説明（Data collection）](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection)および[GitHubのプライバシー声明](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)を参照 |
| jsDelivr | Mermaid本体・依存モジュールの配信 | CDNへのアクセスに伴うIPアドレス、CDN内の取得URL、通信時刻、ブラウザの種類・バージョン、参照元ドメイン情報（送信された場合）、端末識別子その他の診断情報等の利用データが扱われる場合がある。詳細は[jsDelivrのプライバシーポリシー](https://www.jsdelivr.com/terms/privacy-policy)および[公式リポジトリ掲載の同方針](https://github.com/jsdelivr/jsdelivr/blob/master/Privacy%20Policy.md)を参照 |
| 利用者が選択する外部リンク先 | 参考資料・関連サービスへの移動 | 通信・Cookie・利用情報等は各リンク先の運営者の方針に従う |

jsDelivrはCDNの配信を第三者の配信事業者にも委託しています。同事業者は配信に伴うIPアドレス等のブラウザから送信された情報を取り扱う場合があり、jsDelivrが公表する用途には利用状況の分析とセキュリティが含まれます。現在の配信事業者の一覧と各社の方針は[jsDelivrの処理委託先一覧](https://github.com/jsdelivr/jsdelivr/blob/master/Sub-Processors.md)で確認できます。

外部サービスにおけるログの具体的な保存期間・利用目的・処理範囲は、各事業者が公表している方針をご確認ください。本資料が独自に利用状況の記録を実装していないことは、外部サービスやブラウザが通信情報等を扱わないことを意味しません。

### 9. ライセンス・参照先

第三者の技術・素材には、それぞれの権利者が定めるライセンスや利用条件が適用されます。本資料の利用ガイドラインとは区別されます。

| 技術・ライブラリ | ライセンス・公式参照先 |
| --- | --- |
| Mermaid 12.4.1 | MIT。 [公式リポジトリ](https://github.com/mermaid-js/mermaid)・[指定版ライセンス](https://github.com/mermaid-js/mermaid/blob/mermaid%4012.4.1/LICENSE)・[指定版パッケージの依存情報](https://github.com/mermaid-js/mermaid/blob/mermaid%4012.4.1/packages/mermaid/package.json) |
| Sass / jekyll-sass-converter | MIT。 [Ruby Sass 3.7.4](https://rubygems.org/gems/sass/versions/3.7.4)・[jekyll-sass-converter 1.5.2](https://rubygems.org/gems/jekyll-sass-converter/versions/1.5.2) |
| Slate 0.2.0 | CC0-1.0。 [公式リポジトリ](https://github.com/pages-themes/slate)・[指定版ライセンス](https://github.com/pages-themes/slate/blob/v0.2.0/LICENSE) |
| Jekyll | MIT。 [公式リポジトリ](https://github.com/jekyll/jekyll) |
| Liquid | MIT。 [公式リポジトリ](https://github.com/Shopify/liquid) |
| Kramdown / kramdown-parser-gfm | MIT。 [Kramdown](https://github.com/gettalong/kramdown)・[GFMパーサー](https://github.com/kramdown/parser-gfm) |
| jekyll-remote-theme | MIT。 [公式リポジトリ](https://github.com/benbalter/jekyll-remote-theme)のライセンスを参照 |
| 生成用Jekyllプラグイン | 次の6プラグインはMIT。 [readme-index](https://rubygems.org/gems/jekyll-readme-index/versions/0.3.0)・[relative-links](https://rubygems.org/gems/jekyll-relative-links/versions/0.6.1)・[optional-front-matter](https://rubygems.org/gems/jekyll-optional-front-matter/versions/0.3.2)・[default-layout](https://rubygems.org/gems/jekyll-default-layout/versions/0.1.5)・[titles-from-headings](https://rubygems.org/gems/jekyll-titles-from-headings/versions/0.5.3)・[github-metadata](https://rubygems.org/gems/jekyll-github-metadata/versions/2.16.1) |
| Ruby / Bundler | Rubyのライセンス・Bundler（MIT）。 [Rubyライセンス](https://www.ruby-lang.org/ja/about/license/)・[Bundlerの公式情報](https://bundler.io/)を参照 |
| Python / Node.js | Python（PSF License Version 2）・Node.js（MIT）。 [Pythonライセンス](https://docs.python.org/3/license.html)・[Node.jsのライセンス](https://github.com/nodejs/node/blob/main/LICENSE)を参照 |
| GitHub Pages / jsDelivr | 各配信サービスの利用規約・公開方針を参照（8節） |

参照元方針とモジュール取得の一般的な仕様は[MDN：Referrer-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy)および[MDN：JavaScriptモジュールの使用](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules/Modules_on_the_web)も参照してください。

Mermaidや生成用ツールが内包・依存する第三者ライブラリ等には、各ライブラリ固有のライセンスが存在する場合があります。対応する版のパッケージ情報・公式配布物のライセンス表示をご参照ください。

使用技術・通信内容・配信方式に変更がある場合は、本ページの内容を実際の構成に合わせて更新します。

---

[文書情報](01-document-info.md)・[利用ガイドライン](../../GUIDELINES.md)・[資料全体の目次に戻る](../../README.md)
