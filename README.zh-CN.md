[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md) · [Kurmancî](README.ku.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

# NextStorage

> 本私有仓库以 Framework 规范为基础。实现、发布和运行就绪情况需要分别审查。Framework 的原始材料和历史记录均予保留。
>
> [原始规范](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.md) · [规划与分析](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **本地化标准:** 英文是权威版本、默认语言和回退语言。语言选择器提供八种文档版本。 [HCC 政策](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design)

## 仓库与模块依赖

- **独立产品仓库:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [Framework 仓库目录](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.md)

**相关模块与仓库（仅供设计参考，不代表已完成运行时集成）：**

- [NextID](https://github.com/human-centered-computing/nextid) · [Framework 规范](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [Framework 规范](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [Framework 规范](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.md)

## 用途

NextLife 中用于文件与对象存储、存储权限及安全内容交付的应用工作区。

## 设计与验收标准（拟定）

规定对象归属、访问规则、加密、生命周期、备份和经核验的恢复。绝不在公开存储中放置机密或不受限制的敏感文件。

## 架构

应用专用配置、接口和集成在本模块维护。共享开源 Core 组件应独立管理版本，通过 [中央 Core 目录](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.md)引用，而不是复制到本模块。

## 已有工作

NextLife 个人仓库中有 [现有应用工作区 NextStorage](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage)，可供后续评估和迁移参考；**其源代码和配置并未复制到本仓库**。迁移前须审查依赖、许可证、隐私与机密信息。

**状态:** 独立 0.1 试点实现；生产运行和实时集成未获批准。

## 已实现的试点

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) 是唯一的存储引擎；未迁移旧系统。
- 上传意图受保护，使用 SHA-256 和有界的 PDF/PNG/JPEG 筛查；隔离依赖 ClamAV，支持限定范围的不可变引用和经检查的下载。
- NextVote 的保密来源身份以 NextID JWT 和 NextRole 权限绑定租户；源服务每次调用都必须检查当前对资源的授权。不开放浏览器访问或 S3 直链。
- 持久化 SQLite 元数据、真实的逐文件状态及私有聚合指标；运维由 NextMonitor 承担。通过 Docker 打包，采用私有 NextConfig 设置。
- 运行 `npm test`。九项本地合成测试已通过；CI 使用真实 SeaweedFS。参见[实现与 API](docs/IMPLEMENTATION.md)。NextVote/NextDesign 的实时集成、保留机制、分片上传、协调备份恢复、独立安全审查和部署仍待完成。
