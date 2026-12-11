[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md) · [Kurmancî](README.ku.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

# NextStorage

> この非公開リポジトリは Framework 仕様を基に作成されています。実装、リリース、運用準備は個別に審査が必要です。Framework の元資料と履歴は保持されています。
>
> [原仕様](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.md) · [計画と分析](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **ローカライズ標準:** 英語が正本・既定・フォールバックです。言語選択から 8 種類の文書を開けます。 [HCC ポリシー](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design)

## リポジトリとモジュールの依存関係

- **独立した製品リポジトリ:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [Framework リポジトリ一覧](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.md)

**関連するモジュールとリポジトリ（設計上の参照で、実行時の統合を示すものではありません）：**

- [NextID](https://github.com/human-centered-computing/nextid) · [Framework 仕様](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [Framework 仕様](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [Framework 仕様](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.md)

## 目的

ファイルとオブジェクトの保存、ストレージ権限、安全なコンテンツ配信を担う NextLife のアプリ作業領域です。

## 設計と受け入れ基準（案）

オブジェクト所有者、アクセス規則、暗号化、ライフサイクル、バックアップ、復旧の確認方法を定めます。秘密情報やアクセス制限のない機微なファイルを公開ストレージに置きません。

## アーキテクチャ

アプリケーション固有の設定、インターフェース、連携はここで管理します。共有のオープンソース Core コンポーネントは独立してバージョン管理し、このモジュールに複製せず [中央 Core カタログ](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.md)から参照します。

## 既存の作業

個人の NextLife リポジトリには [既存のアプリ作業領域 NextStorage](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage)があります。将来の評価と移行の参考資料であり、**ソースコードや構成はここにコピーされていません**。移行前に依存関係、ライセンス、プライバシー、秘密情報を確認してください。

**状態:** 独立した 0.1 試験実装です。本番稼働および実運用での統合は未承認です。

## 実装済みの試験導入

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) が唯一の保存エンジンで、旧システムの移行はありません。
- 保護されたアップロード意図、SHA-256、範囲を限定した PDF/PNG/JPEG 検査、ClamAV に依存した隔離、対象を限定した不変参照、確認済みダウンロードを扱います。
- NextVote の機密性のあるソース ID は NextID JWT と NextRole 権限でテナントに紐づきます。ソース側は呼び出しごとに現在のリソース権限を検査します。ブラウザーからのアクセスや直接 S3 URL はありません。
- SQLite の永続メタデータ、ファイル単位の正確な状態、非公開の集計指標を扱います。運用は NextMonitor の担当です。非公開 NextConfig 設定を使って Docker にパッケージングします。
- `npm test` を実行してください。ローカルの合成テストは 9 件成功し、CI は実際の SeaweedFS を含みます。[実装と API](docs/IMPLEMENTATION.md)。NextVote/NextDesign の本番連携、保持、マルチパート、調整されたバックアップ・復元、独立したセキュリティ審査、デプロイは未完了です。
