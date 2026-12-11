[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md) · [Kurmancî](README.ku.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

# NextStorage

> This private repository is initialized from the Framework specification. Implementation, release and operational readiness require separate review. The original Framework material and history are preserved.
>
> [Source specification](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.md) · [Planning and analysis](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **README language standard:** English is canonical and the fallback. The eight README translations can be selected above. [HCC policy](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design)

## Repository and module dependencies

- **Independent product repository:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [Framework repository catalog](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.md)

**Related modules and repositories (design references; not proof of runtime integration):**

- [NextID](https://github.com/human-centered-computing/nextid) · [Framework specification](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [Framework specification](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [Framework specification](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.md)

## Purpose

NextStorage is the NextLife application workspace for file and object storage, storage permissions, and secure content delivery.

## Design and acceptance criteria (proposed)

Specify object ownership, access rules, encryption, lifecycle, backup and verified recovery. Never place secrets or unrestricted sensitive files in public storage.

## Architecture

Application-specific configuration, interfaces, and integrations belong here. Shared open-source Core components should remain independently versioned and be referenced through the central [Core catalog](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.md), rather than copied into this module.

## Existing work

The personal NextLife repository contains an [existing NextStorage app workspace](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage). It is a reference for later assessment and migration; **its source code and configuration have not been copied here**. Review dependencies, licenses, privacy, and secrets before any migration.

**Status:** Independent 0.1 pilot implementation; production and live integrations are not approved.

## Implemented pilot

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) is the only storage engine; no legacy migration.
- Protected upload intents, SHA-256 and bounded PDF/PNG/JPEG screening, ClamAV-dependent quarantine, scoped immutable references and checked download.
- Tenant-bound confidential NextVote source identity via NextID JWT and NextRole permission; the source must check current resource entitlement on every call. No browser access or direct S3 URLs.
- Persistent SQLite metadata, truthful per-file status and private aggregate metrics; operations belong to NextMonitor. Docker packaging with private NextConfig settings.
- Run `npm test`. Nine local synthetic tests passed; CI includes real SeaweedFS. [Implementation and API](docs/IMPLEMENTATION.md). Live NextVote/NextDesign, retention, multipart, coordinated backup/restore, independent security review and deployment remain pending.
