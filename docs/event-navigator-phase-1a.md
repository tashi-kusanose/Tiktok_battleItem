# Kazz Event Navigator — Phase 1-A
設計検証専用。既存公開ページ、catalog.mjs、Supabaseテーブルは変更しない。

## データ契約 v1
- schemaVersion: 1; slug: 固定ID; revision: 正整数; status: draft / reviewed（公開は別の操作）。
- title, summary: プレーンテキスト。timezone: Asia/Tokyo。日時は秒までのJST ISO形式。期間は開始を含む、終了を含まない。不明はnull。
- sources: id, label, locator（元資料の位置）。AI抽出後も人が照合し、未確認箇所を明記する。内部資料のURLや個人情報は公開用データに含めない。
- phases: id, name, start/end; teams: id, name。複数ラウンド・チームを分離。
- gifts: id, name, coins（不明はnull、0とは区別）。画像・切り抜き座標は次段階で追加設計。
- missions: id, name, period(day/phase/event), metric, target, limit, giftId, rewards[{unit,amount}], note。人数は unique_people、延べ人数は person_occurrences、個数は gift_quantity。観測済みの人数を手入力する。重複排除やTikTok側の達成判定を自動で行うものではない。
- pointRules: input/output/rate/cap/capPeriod/note。コイン・ダイヤ・いいね・投票券を別入力として保存する。cap適用順、端数処理、同一入力の重複加算禁止、適用時間帯の分割は計算エンジン設計で確定。
- multipliers: start/end（JST HH:mm、終了は排他的）、factor、pointRuleIds、note。明示したポイントルールにだけ適用しミッション報酬を暗黙に倍増しない。重複時間帯・日付例外は後続設計。
- gifts/missions/pointRules/multipliers の共通項目: audience (creator/viewer), phaseIds/teamIds（空配列は全対象）, certainty (confirmed/provisional/conflict/unknown), sourceIds。confirmedは資料上の条件が確認済みという意味で公式側の実績を保証しない。
- rewards: id/name/description（順位報酬・進出条件の表示用）。presentation: accent（HEX）、表示モジュールの順序、バナー、テーマ設定は次段階で拡張。
- event_pt / support_pt / vote_ticket / special_ticket / lottery_pt は独立単位。合算しない。ミッション間の同一ギフト・人数・期間の重複があり得るため、個別コストの単純合算を禁止。

## 確認した既存イベント
| 既存ページ | データ契約で表すもの／追加検討 |
|---|---|
| masters | 延べ人数、日次3回、期間限定、JST 0時リセット。 |
| masters-yearend-2026 | 本戦/FINAL、時間帯別倍率、いいね上限、資料不一致の扱い。 |
| community-boost | 異なる視聴者の人数、期間累計、単価未確定、コインとダイヤの仮定分離。 |
| king-of-stage | 未発表ギフト価格、ダイヤ基準、複数日程。 |
| music-stage | チーム別報酬、日付別ボーナス、資料上限の不一致。 |
| fandom | チーム別目標、視聴者/配信者の別、投票券。 |
LIVE fest は現mainに存在しないため未照合。招待、ダブルブラスト等の詳細は原本確認後にモデルを拡張する。

## 今回の実装範囲
core.mjs: データ形式・参照先の基礎検証、単一ミッションの進捗/報酬、必要コインの算定。未確定条件の試算はnull、人数ミッションのコインは最低額。サンプルは既存COMMUNITY BOOSTの一部のみ。全イベントの変換・全体計算機・日付限定/重複/上限/倍率のエンジン・公開審査は未実装。validateEvent は構造の基礎検証であり、公開許可や完全性の保証ではない。

## Phase 1-B / 1-C / 2
1. 管理画面は隔離環境で、基本情報→日程→チーム→ギフト→ミッション→ルール→確認の順に編集。プレビューと下書きの保存・JSON入出力を先行。公開ボタンは未実装または無効化。
2. Supabase採用時は既存 kazz_event_pages を変更せず、別の下書き・版管理・公開スナップショットを設計する。管理者の明示的な権限をサーバー/RLSで検証。匿名・一般認証ユーザーには下書きへのアクセスや書き込みを許可しない。ブラウザに秘密鍵を置かない。Storageも公開用画像と非公開原本を分離。公開用データは許可フィールドのみ、HTMLではなくtextContent等で表示する。既存一覧は従来の許可リストを維持し、連携は後続の別変更として検証する。
3. 開発環境の費用・既存プロジェクトの無料枠を確認するまでは追加プロジェクト作成や有料APIを使わない。公開は手動承認、差し戻しと前版復元を設計する。

## テスト
node --test tests/event-navigator.test.mjs
