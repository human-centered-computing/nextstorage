[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md) · [Kurmancî](README.ku.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

# NextStorage

> Bu özel depo Framework tanımından başlatılmıştır. Geliştirme, sürüm ve işletim hazırlığı ayrı inceleme gerektirir. Asıl Framework malzemesi ve geçmişi korunur.
>
> [Kaynak tanım](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.tr.md) · [Planlama ve analiz](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **README dil standardı:** İngilizce kaynak ve yedek dildir. Sekiz README sürümü yukarıdan seçilebilir. [HCC politikası](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design)

## Depo ve modül bağımlılıkları

- **Bağımsız ürün deposu:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [Framework depo kataloğu](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.tr.md)

**İlgili modüller ve depolar (tasarım bağlantılarıdır; çalışan entegrasyon kanıtı değildir):**

- [NextID](https://github.com/human-centered-computing/nextid) · [Framework tanımı](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.tr.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [Framework tanımı](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.tr.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [Framework tanımı](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.tr.md)

## Amaç

NextStorage, NextLife platformunda dosya ve nesne depolama, depolama izinleri ve güvenli içerik sunumu için planlanan uygulama çalışma alanıdır.

## Tasarım ve kabul ölçütleri (önerilen)

Nesne sahipliğini, erişim kurallarını, şifrelemeyi, yaşam döngüsünü, yedekleme ve doğrulanmış kurtarmayı tanımlayın. Gizli bilgileri veya korunmayan hassas dosyaları açık depolama alanına koymayın.

## Mimari

Uygulamaya özgü ayarlar, arayüzler ve entegrasyonlar burada bulunur. Ortak açık kaynak Core bileşenlerini buraya kopyalamak yerine [merkezî Core kataloğundan](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.tr.md) sürümleri belirlenerek kullanırız.

## Mevcut çalışma

Kişisel NextLife deposunda [mevcut NextStorage uygulama klasörü](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage) bulunuyor. Bu bağlantı ileride inceleme ve uyarlama için referanstır; **kaynak kodlar ve yapılandırmalar bu depoya henüz aktarılmadı**. Taşımadan önce bağımlılıklar, lisanslar, gizlilik ve sır niteliğindeki veriler gözden geçirilmelidir.

**Durum:** Bağımsız 0.1 pilot uygulaması; üretim ve canlı entegrasyonlar onaylanmadı.

## Pilot uygulama

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) tek depolama motorudur; eski veri taşıması yoktur.
- Korumalı yükleme isteği, SHA-256 ve sınırlandırılmış PDF/PNG/JPEG tür kontrolü, ClamAV'a bağlı karantina, kapsamlı değişmez referans ve kontrollü indirme.
- NextID JWT ve NextRole izniyle kuruma bağlı gizli NextVote servis kimliği; kaynak her istekte güncel kaynak yetkisini kontrol etmelidir. Tarayıcı erişimi veya doğrudan S3 adresi yoktur.
- Kalıcı SQLite üstverisi, gerçek dosya durumu ve özel toplu ölçümler; işletim NextMonitor'a aittir. Özel NextConfig ayarlarıyla Docker paketi.
- `npm test` çalıştırın. Dokuz yerel sentetik test geçti; CI gerçek SeaweedFS testini içerir. [Uygulama ve API](docs/IMPLEMENTATION.md). Canlı NextVote/NextDesign, saklama, parçalı yükleme, koordineli yedek/kurtarma, bağımsız güvenlik incelemesi ve dağıtım bekliyor.
