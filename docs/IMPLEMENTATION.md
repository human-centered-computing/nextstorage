# NextStorage 0.1 pilot — implementation contract (NST-A01)

User authorized implementation in the independent HCC product repository on 2026-12-04. Original analysis and history remain in [NextRoadMap](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage). This is not a production release.

## Architecture and boundaries

- Shared [NextStorage-Core](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) owns SeaweedFS; 4.56 source revision `604d3910123912cf3e0e4208b0bd38f117373fa7`, verified release image digest `sha256:01e431db4f26c46be5c9a038e52931e7a067066b4d1fa3cbf08f720481f8466d`, Apache-2.0. Core pilot evidence: [Actions](https://github.com/human-centered-computing/nextopensource/actions/runs/47422684884). No MinIO/legacy access or upstream source copy.
- Product: Node native HTTP, crypto, SQLite WAL (single replica; no shared NFS) and a narrow SigV4 S3 adapter. Node was chosen over a new JVM runtime to match the existing NextNotify architecture and avoid external dependencies for a small service. The independent metadata database is not shared with consumers. New versions are separate immutable object IDs/versions, never overwrites of a ready object.
- NextID supplies verified RS256 issuer, audience, expiration, subject and institution. NextRole must grant `nextstorage.produce` only to reviewed confidential source service accounts. NextConfig maps exact client, subject, tenant and private bucket credentials; duplicate bucket names across tenants are rejected. The pilot enables NextVote only. A separately allowlisted browser client may access personal files and tenant-scoped monitor counts with signed claims; source endpoints remain private. No public URLs, admin credentials, or automatic access grants.
- **Critical entitlement boundary:** NextVote backend must check current NextID/NextRole resource entitlement for the person before **every** create/status/upload/download call, derive actor and resource scope itself, and ensure the exact returned object belongs to the authorized intent before binding it. NextStorage verifies the calling service/tenant/module and exact immutable scope; a compromised source service could misassert actor access within its own scope. Do not pass untrusted client-specified actor or resource values through. NextVote's independent attachment pilot checks the approved resource registry and introspects the browser token for every request; live NextID/NextRole deployment and revocation acceptance are pending. No secret ballot payloads.
- Upload intents are one file per request key, expire after ten minutes, max 10 MiB, require SHA-256/length and declared type. PDF/PNG/JPEG signature/ending checks are a conservative screening step, **not a parser or guarantee of safe content**. ClamAV clamd INSTREAM is required for ready state; unavailable or infected data cannot be delivered. Production requires reviewed malware/content and PDF safety policy, scanner limits and signature updates. The scanner runs on a restricted internal network; bytes are not sent externally.
- Per-file states: pending, uploading, quarantined, ready, failed, rejected. Identical bytes can retry before expiry; mismatched retry rejected. A process restart marks interrupted uploads failed; stored bytes may remain and require authorized lifecycle handling. No automatic destructive cleanup. Download rechecks stored length and checksum; sends attachment only.
- Metrics are scoped aggregates, no filenames, object IDs, contents, actors or links. Unknown capacity/backup/restore/service availability remain unknown; `/health` is liveness, not proof of storage health. NextMonitor owns these operational measures; no critical NextNotify event is emitted by an individual failed upload. NextMonitor consumes aggregate counts through the shared NextDesign shell; verified capacity/backup/restore and NextLog/NextNotify remain separate.

## Version 1 API

Base `/api/nextstorage`, private gateway/server-to-server bearer. Errors: stable JSON `{"code":"..."}`, no raw backend messages. Valid source only except liveness.

| Method | Path | Request/response |
|---|---|---|
| GET | /health | liveness only |
| POST | /intents | JSON `resource,revision,purpose,actor,requestKey,mediaType,size,sha256`; returns protected reference and state |
| PUT | /objects/{objectId}/content | raw bounded bytes, exact Content-Type; `X-NextStorage-Scope` is base64url JSON scope below |
| POST | /objects/{objectId}/status | JSON scope; returns protected reference/state |
| POST | /objects/{objectId}/download | JSON scope; checked attachment bytes |
| GET | /metrics | source-scoped state counts; unmeasured operational fields unknown |

Scope is `{resource,revision,purpose,actor,version}`. Purpose is `reference_material` or `response_attachment` and must be authorized by the source. Resource/revision/actor are bounded opaque identifiers, not names. Reference includes `objectId,version,state,resource,revision,purpose,mediaType,size,sha256,expiresAt` (milliseconds); physical key and bucket never returned. Source must not bind pending/quarantined/rejected refs as usable attachments. A failed required upload is pending/blocked under the source's closing-window policy; optional upload failure need not invalidate an otherwise valid survey.

## Isolated configuration

`npm test` runs synthetic tests with in-memory object providers and injected scanner. CI builds the pinned Node image and verifies a signed exact SeaweedFS image before testing real S3 with isolated disposable synthetic accounts and buckets. The CI scanner is injected, not a ClamAV acceptance test. Never run the synthetic script against a production network or bucket.

For a separately approved local pilot, provision a private SeaweedFS 4.56 endpoint following Core's signed-image procedure, one owned bucket and dedicated non-admin credentials per tenant. Mount NextConfig-owned JSON in the shape:

```json
{
  "tenants":[{"id":"synthetic-tenant","endpoint":"https://private-storage.example","bucket":"synthetic-bucket","accessKeyEnv":"PILOT_ACCESS_KEY","secretKeyEnv":"PILOT_SECRET_KEY"}],
  "sources":[{"tenant":"synthetic-tenant","module":"nextvote","clientId":"nextvote-confidential","subject":"exact-service-account-subject"}]
}
```

Runtime env file supplies `NEXTSTORAGE_ISSUER`, `NEXTSTORAGE_AUDIENCE=nextstorage`, `NEXTSTORAGE_JWKS_URL`, mapped credential env names, `NEXTSTORAGE_CLAMD_HOST` and optionally `NEXTSTORAGE_CLAMD_PORT`. Never commit secrets. Set `NEXTSTORAGE_CONFIG_PATH` and `NEXTSTORAGE_ENV_FILE` to reviewed NextConfig files then `docker compose up -d --build`; loopback 8099 only. NextConfig must provide private routing/TLS to NextID, SeaweedFS and clamd. Do not expose the port to the internet. This repo does not modify existing deployments or volume ownership.

## Remaining acceptance gates

No production, migration, full tenant security certification or independent review. Live NextConfig and identity acceptance, verified entitlement/revocation, NextArchive retention/holds and controlled delete/orphan cleanup, quota/count policies at source, multipart/resume, versioned export, verified backup/restore of metadata + bytes + permissions, encryption/key custody, NextMonitor/NextLog/NextNotify and independent security/license/accessibility review are pending. Core's backup test does not prove application database restore. Maintain a coordinated offline or reviewed consistent SQLite + object snapshot and restore into a separate environment before rollout; no deletion of original files. No measured human benefit claimed; proposed NextResult evaluation: upload success/time, access errors, lost files, detected harms and verified recovery time across supported user groups.

AI-assisted implementation; final release requires accountable human owner and independent review. 

## NextLife browser pilot

Set `browserClients` to the reviewed browser client IDs in the private configuration. Signed tenant and subject derive personal ownership; `nextstorage.view` permits list/download, `nextstorage.create` additionally permits upload. No cross-user list or public link. Routes: GET /personal/files, POST /personal/intents, PUT /personal/objects/{id}/content, POST /personal/objects/{id}/download; GET /monitor requires nextmonitor.view and returns only tenant aggregates. NextDesign proxies these routes only; confidential source endpoints stay internal. The list returns up to 100 recent current entries and up to 100 recent trash entries separately. NextDesign can open verified PDF, PNG, and JPEG downloads in a local browser preview tab. POST /personal/objects/{id}/trash and POST /personal/objects/{id}/restore take the exact version in a JSON body and require the same signed personal owner and both view and create roles. Trash blocks further downloads until restored; it does not remove provider bytes. The NextVote attachment pilot and NextMonitor page do not establish production readiness.

For a personal-files-only deployment, set `sources: []` and supply the explicit
browser-client and tenant allowlists. No other application is needed at startup;
signed NextID audience/tenant/roles, the private S3 bucket and scanning still apply.
An empty source list does not grant access to a producer.
