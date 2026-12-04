# NextStorage

[English](README.md) · [Deutsch](README.de.md) · [Türkçe](README.tr.md) · [العربية](README.ar.md)

> Dieses private Repository wurde anhand der Framework-Spezifikation eingerichtet. Implementierung, Veröffentlichung und Betriebsreife erfordern eine gesonderte Prüfung. Originalmaterial und Historie bleiben im Framework erhalten.
>
> [Quellspezifikation](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.de.md) · [Planung und Analyse](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **Lokalisierungsstandard:** Englisch ist die maßgebliche Standard- und Ausweichsprache; Deutsch, Türkisch und Arabisch sind obligatorische auswählbare Übersetzungen. Bestehende zusätzliche Sprachen können beibehalten werden. Siehe [HCC-Richtlinie](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design).

## Repository und Modulabhängigkeiten

- **Eigenständiges Produkt-Repository:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [Framework-Repository-Katalog](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.de.md)

**Verbundene Module und Repositories (Entwurfsreferenzen, kein Nachweis laufender Integrationen):**

- [NextID](https://github.com/human-centered-computing/nextid) · [Framework-Spezifikation](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.de.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [Framework-Spezifikation](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.de.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [Framework-Spezifikation](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.de.md)

## Zweck

NextStorage ist der NextLife-Anwendungsarbeitsbereich für Datei- und Objektspeicher, Speicherberechtigungen und sichere Bereitstellung von Inhalten.

## Entwurfs- und Abnahmekriterien (vorgeschlagen)

Definieren Sie Objektverantwortung, Zugriffsregeln, Verschlüsselung, Lebenszyklus, Sicherung und geprüfte Wiederherstellung. Geheimnisse oder ungeschützte sensible Dateien gehören niemals in öffentliche Speicher.

## Architektur

Anwendungsspezifische Konfiguration, Schnittstellen und Integrationen gehören hierher. Gemeinsame Open-Source-Core-Komponenten bleiben unabhängig versioniert und werden über den zentralen [Core-Katalog](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.md) referenziert, statt in dieses Modul kopiert zu werden.

## Bestehende Arbeiten

Das persönliche NextLife-Repository enthält einen [bestehenden NextStorage-Anwendungsarbeitsbereich](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage). Er dient als Referenz für spätere Bewertung und Migration; **sein Quellcode und seine Konfiguration wurden noch nicht hierher kopiert**. Prüfen Sie Abhängigkeiten, Lizenzen, Datenschutz und Geheimnisse vor jeder Migration.

**Status:** Eigenständige Pilotimplementierung 0.1; Produktion und Live-Integrationen sind nicht freigegeben.

## Implementierter Pilot

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) ist die einzige Speicher-Engine; keine Altdatenmigration.
- Geschützte Upload-Absichten, SHA-256 und begrenzte PDF/PNG/JPEG-Typprüfung, ClamAV-abhängige Quarantäne, bereichsgebundene unveränderliche Referenzen und verifizierter Download.
- Mandantengebundene vertrauliche NextVote-Dienstidentität über NextID-JWT und NextRole-Berechtigung; die Quelle muss bei jedem Aufruf die aktuelle Ressourcenberechtigung prüfen. Kein Browserzugriff und keine direkten S3-URLs.
- Persistente SQLite-Metadaten, tatsächlicher Dateistatus und private aggregierte Kennzahlen; Betrieb gehört zu NextMonitor. Docker-Paket mit privaten NextConfig-Einstellungen.
- `npm test` ausführen. Sieben lokale synthetische Tests bestanden; CI enthält einen echten SeaweedFS-Test. [Implementierung und API](docs/IMPLEMENTATION.md). Live-NextVote/NextDesign, Aufbewahrung, Multipart, koordinierte Sicherung/Wiederherstellung, unabhängige Sicherheitsprüfung und Bereitstellung stehen aus.
