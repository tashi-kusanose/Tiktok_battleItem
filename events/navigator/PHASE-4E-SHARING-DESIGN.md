# Kazz Event Navigator — Phase 4-E-1 共有進捗・配信者ホーム連携設計

状態: 設計および純粋関数の参照実装。DB未変更、公開未実施。既存の本番・ローカル保存を維持する。

## 1. 確認した既存構造（読み取りのみ）
- 本番 Supabase tiktoklive-item-manager: streamer_profiles.id (uuid) は配信者の安定識別子。owner_user_id と slug は別属性。streamer_tools.streamer_id (uuid), tool_type, target_url, is_visible, sort_order で既存ホームのツールを管理。streamer_login_accounts に owner_user_id が存在。
- 同本番の app_state: room_key, public_room_id, owner_user_id, state_data。既存の閲覧・管理トークンを持つ。トークン値、メール等は取得せず、既存権限方式を変更しない。
- 開発用 Supabase kazz-event-navigator: navigator_admins, navigator_drafts, navigator_publications の3テーブル。下書き3件、公開0件。全テーブルRLS有効。別プロジェクト間の auth.users や UID が一致する前提は禁止。
- 既存 tracker-model.mjs の countKey とローカル保存キーを維持する。配信者ホームとアイテム管理の実際のクライアントコードおよび認証互換性は、今後追加確認する。

## 2. IDとURL
- 共通配信者IDは既存ホームの streamer_profiles.id を将来の正規識別子として採用候補とする。ホーム未利用時は独立した共有グループUUIDを発行し、後から双方の所有者権限を確認して紐付ける。表示名・メール・slugによる自動紐付けは禁止。
- イベント情報は従来の view.html?id=<publication UUID>。進捗共有ルームはイベントの公開版と配信者（または単体グループ）の組合せごとに分離。新規ルームごとにUUIDを生成し、複数配信者・複数イベントを扱える。
- 予定ルート: progress-view.html?room=<room UUID> / progress-manage.html?room=<room UUID>。URLに認証トークン、パスワード、管理キーを含めない。URLを知っていることは編集権限を意味しない。
- 統合版は将来の配信者ホームの管理入口から起動。閲覧と管理の入口を分ける。各ツールの単体利用を維持。統合版は同じ共有ルームおよびアイテムルームを利用する。DB統合や iframe 内への管理トークン埋め込みを前提にしない。
- 別DB間のリンク登録は相手側所有権の確認後のみ。直接外部キーは使えない。連携解除しても個々のデータは消さない。

## 3. 新規データモデル案（Event Navigator 開発DBのみ）
|候補テーブル|主な属性|公開範囲|
|---|---|---|
|navigator_share_rooms|id, publication_id, publication_version, owner_id, display_name, active, visibility, revision|認証されたメンバー、公開許可された限定投影|
|navigator_share_members|room_id, user_id, role, active|所有者・本人の必要情報のみ|
|navigator_share_bindings|room_id, provider, external_profile_id, external_room_ref, verified_at, revoked_at|所有者のみ。管理トークンは格納しない|
|navigator_share_cells|room_id, count_key, count, revision, updated_at|メンバー。公開許可された場合は限定投影|
|navigator_share_operations|room_id, operation_id, actor_id, payload_hash, resulting_revision, created_at|サーバー専用、重複実行防止|
|navigator_share_actuals|room_id, scope_key, confirmed result fields, revision|初期値は非公開。個別に公開許可された結果のみ投影|

公開版は発行時に確定したミッション定義へ固定する。公開更新時に条件が変わる場合は、新しい定義への明示的な移行とプレビューを要求。既存キー互換の確認なく進捗を上書きしない。公開停止時は閲覧・同期を停止する。公開履歴がない現在の下書きを勝手に公開しない。初期検証には架空の非公開テスト用スナップショットを使用する。

## 4. 権限・セキュリティ
- 初期公開範囲は非公開。owner / editor / viewer を分離。Event Navigatorのシステム管理者と共有ルーム管理者は同義ではない。
- owner: メンバーの招待・取消、公開設定、連携設定。editor: 許可されたルームの進捗編集。viewer: 閲覧のみ。モデレーターを認証済みユーザーに紐付ける。権限はDBの所属レコードで確認し、ユーザー入力のroleを信頼しない。
- RLSと明示的な最小権限GRANTを適用。共有テーブルの直接書き込みは禁止する案。トランザクションの実装時は、サーバー側で認証・所属・ルーム・公開版・命令の検証を行い、ロックと一意制約で競合を処理する。SECURITY DEFINERを必要とする場合は非公開スキーマの最小権限関数と明示的な認可を設計・レビューし、公開関数のEXECUTEを制限する。
- 匿名閲覧は所有者が明示的に公開を許可したルームの必要最小限の投影に限る。公開テーブルの全件取得を避け、ルーム指定の読み取りAPIと失効可能な公開リンク方式を検討。メール・所有者ID・連携先の管理ID/トークン・操作履歴・非公開実績を出さない。
- 開発環境で匿名、他ルーム、閲覧者、失効済み編集者による直接API操作、Realtime購読を否定テスト。新規テーブルはRLS検証・advisors完了まで一般公開しない。

## 5. 進捗同期
- 1セルの識別子は (room_id, countKey) 。既存 countKey の対象、チーム、日付(JST)、期間、ミッション条件を維持する。
- +1/+5等は差分コマンド。DBで原子的加算し、2端末で同時入力しても合計を保持。
- 数値を直接修正する set、リセットは期待セルrevisionの一致を要求。複数リセットは全件成功または全件失敗。古い画面からの上書きは拒否。
- 操作UUIDによる冪等性。再送が同一内容なら二重加算しない。異なる内容/操作者によるUUID再利用は拒否。DB側の一意制約とトランザクションが必須。
- Realtimeは更新通知に限定し、初回・再接続・欠落時はDBの最新値を再取得。通信障害中は未送信と明示し、結果不明の操作は同じUUIDで再送。古いキャッシュを正しい実績と表示しない。履歴保持期間と再送期限は整合させる。
- 個人用端末保存は残し、共有開始時に自動アップロードしない。所有者が選択・確認した値を初回のみ移行する手順を追加。別ルーム・別配信者の保存キーと混ぜない。
- 定期コメントは最新の同期済み進捗から生成。必要総コインは固定指標、実績コインは結果のみ。残りコイン・コイン進捗率は禁止。実績公開は別設定。

## 6. 無料枠・運用
Supabase組織のFreeプランを確認。既存2プロジェクトを維持し、新規有料契約や第3プロジェクトは作らない。公開資料ではRealtime 月200万メッセージ・ピーク200接続、DB 500MB/プロジェクト。組織内の他ツールと利用枠を共有する点に注意。実測使用量・残量は未確認。
- 1ルーム単位で購読、タブ非表示・退出時に不要な購読を停止。連続入力は短時間で集約するが、コマンドの冪等性を保持。公開閲覧者の急増時は低頻度更新等の代替モードを検討。
- 上限接近時は共有の新規利用を制限し、従来の個人用方式を維持。有料アップグレードを自動実施しない。
- 参考試算: 300更新/時 × 4時/日 × 30日 × 10購読端末 = 36万配送/月（更新通知だけ。再接続・他機能・他プロジェクト分別）。実測値ではない。
- 公式資料: https://supabase.com/docs/guides/realtime/pricing 、https://supabase.com/docs/guides/realtime/limits 、https://supabase.com/docs/guides/platform/billing-on-supabase 、https://supabase.com/docs/guides/api/securing-your-api 。新規テーブルのData API自動公開に関する変更も確認し、既定権限に依存しない。

## 7. 次の実装順序
4-E-1: 設計・参照モデル・テスト（本コミット群）。
4-E-2: 開発DBの新規テーブル、明示GRANT/RLS、非公開共有管理画面、認証方式、権限テスト。ルーム作成・閲覧/管理リンク生成。
4-E-3: 共有管理画面・閲覧画面、同期処理とローカル互換。
4-E-4: 同時更新、再送、競合、通信切断、権限失効の実DB/実ブラウザ検証。
4-E-5: 定期コメント・実績集計連動。
4-E-6: 無料枠実測、スマホ検証。既存本番への反映は別途確認。
4-F: 配信者共通ID・既存ツール紐付けの実装。
4-G: 配信者ホームの連携入口。
4-H: 統合管理ページと共通権限。Phase 5: LIVE連携。

## 8. 検証用コード
shared-progress-model.mjs はサーバーに接続しない純粋関数の参照モデル。trusted access はテスト用に渡す値であり、ブラウザ側認可には使用しない。shared-progress-model.test.mjs で27項目を検証。実DBのトランザクション/RLS/RealtimeやURLページ、実端末検証は未実施。開発版への配備も本工程では行わない。
