# iMac NextLife yerel NextStorage

NextStorage uygulaması AGPL-3.0-only lisanslıdır. Nesne katmanı SeaweedFS, dosya taraması ClamAV’dır. Bu kurulum yalnız özel Docker ağlarına bağlanır ve mevcut kullanıcı dosyalarını taşımaz.

- `HCC_INGRESS_NETWORK` ortam değişkeninde mevcut yerel NextLife Docker ağını belirtin. `start-nextlife-local.sh` yerel nesne ayarlarını hazırlar, servisi ve taramayı başlatır. Özel çalışma dosyaları repoya girmez.
- Yerel NextID, tarayıcıya `nextstorage` hedef kitlesi ve yetkili kullanıcıya imzalı yerel tenant bilgisini verir. NextApprove için ayrı, yalnızca depoya belge iletebilen hizmet kimliği kullanılır.
- İmzaya yeni belge gönderildiğinde orijinal ve sonradan üretilen imzalı sürüm NextStorage’da saklanır. NextApprove baytları değil, sürüm referanslarını ve onayı saklar.
- ClamAV sonuç vermezse yeni dosyalar hazır sayılmaz; tarama atlanmaz.
- Uzak sunucuya kurulmaz; eski PDF’ler için ayrı, özet karşılaştırmalı aktarım gerekir.
