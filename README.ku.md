[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md) · [Kurmancî](README.ku.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

# NextStorage

> Ev depo ya taybet li gorî taybetmendiyên Framework hatiye destpêkirin. Pêkanîn, weşandin û amadebûna xebitandinê pêdivî bi nirxandina cuda heye. Belge û dîroka orîjînal a Framework tên parastin.
>
> [Taybetmendiyên çavkaniyê](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.md) · [Plansazî û analîz](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **Standardê wergerê:** Îngilîzî zimanê bingehîn, xwerû û yê vegerê ye. Hilbijêrê zimanî heşt guhertoyên belgeyan pêşkêş dike. [Polîtîkaya HCC](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design)

## Girêdayiyên depo û modulê

- **Depoya hilbera serbixwe:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [Kataloga depoyên Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.md)

**Modul û depoyên têkildar (çavkaniyên sêwiranê ne, ne delîlên entegrasyona di dema xebitandinê de):**

- [NextID](https://github.com/human-centered-computing/nextid) · [Taybetmendiyên Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [Taybetmendiyên Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [Taybetmendiyên Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.md)

## Armanc

Qada sepana NextLife ji bo depokirina pel û objeyan, destûrên depoyê û radestkirina ewle ya naverokê ye.

## Sêwiran û pîvanên pejirandinê (pêşniyar)

Xwedîtiya objeyan, rêgezên gihîştinê, şîfrekirin, gera jiyanê, kopiyên ewlehiyê û vegerandina piştrastkirî diyar bikin. Qet agahiyên veşartî an pelên hestiyar ên bêsînor li depoya giştî nekin.

## Mîmarî

Veavakirin, navrû û entegrasyonên taybet ên sepanê li vir tên rêvebirin. Pêkhateyên hevpar ên Core yên çavkaniya vekirî divê bi guhertoyên serbixwe bimînin û bi rêya [kataloga navendî ya Core](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.md) bên referanskirin, ne ku di vê modulê de bên kopîkirin.

## Karê heyî

Di depoya kesane ya NextLife de [qada karê ya heyî ya sepanê NextStorage](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage). heye. Ew ji bo nirxandin û veguhastina piştre çavkaniyek e; **koda çavkanî û veavakirina wê li vir nehatine kopîkirin**. Berî veguhastinê girêdayî, lîsans, taybetmendî û agahiyên veşartî binirxînin.

**Rewş:** Pêkanîna ceribandinê ya serbixwe 0.1 e; xebitandina berhemê û entegrasyonên zindî nehatine erêkirin.

## Ceribandina pêkanînê

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) motora depokirinê ya yekane ye; veguhastina pergaleke kevn tune ye.
- Niyetên barkirinê yên parastî, SHA-256 û kontrola sînordar a PDF/PNG/JPEG, karantîna bi ClamAV ve girêdayî, referansên neguherbar ên di çarçoveyê de û daxistina kontrolkirî.
- Nasnameya çavkaniya nepenî ya NextVote bi NextID JWT û destûra NextRole bi kirêdarê ve girêdayî ye. Di her bangê de çavkanî divê destûra heyî ya çavkaniyê kontrol bike. Gihîştina gerokê û girêdanên rasterast ên S3 tune ne.
- Metadaneyên domdar ên SQLite, rewşa rast a her pelî û pîvanên kombûyî yên taybet; xebat li NextMonitor e. Pakêtkirina Docker bi mîhengên taybet ên NextConfig.
- `npm test` bixebitînin. Neh testên sentetîk ên herêmî derbas bûn; CI SeaweedFS yê rast dihewîne. [Pêkanîn û API](docs/IMPLEMENTATION.md). NextVote/NextDesign di xebatê de, parastin, barkirina pirparçe, kopî û vegerandina hevrêz, nirxandina ewlekariyê ya serbixwe û belavkirin hîn li bendê ne.
