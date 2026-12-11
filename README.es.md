[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md) · [Kurmancî](README.ku.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

# NextStorage

> Este repositorio privado parte de la especificación del Framework. La implementación, la publicación y la preparación operativa requieren una revisión por separado. Se conservan el material y el historial originales del Framework.
>
> [Especificación original](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.md) · [Planificación y análisis](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **Estándar de localización:** El inglés es el idioma canónico, predeterminado y de respaldo. El selector ofrece las ocho versiones de la documentación. [Política de HCC](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design)

## Dependencias del repositorio y del módulo

- **Repositorio de producto independiente:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [Catálogo de repositorios del Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.md)

**Módulos y repositorios relacionados (referencias de diseño, no pruebas de integración en funcionamiento):**

- [NextID](https://github.com/human-centered-computing/nextid) · [Especificación del Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [Especificación del Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [Especificación del Framework](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.md)

## Propósito

Espacio de NextLife para almacenar archivos y objetos, gestionar sus permisos y entregar contenido de forma segura.

## Diseño y criterios de aceptación (propuesta)

Especifica propiedad de objetos, reglas de acceso, cifrado, ciclo de vida, copias de seguridad y recuperación verificada. Nunca guardes secretos ni archivos sensibles sin restricciones en almacenamiento público.

## Arquitectura

La configuración, las interfaces y las integraciones específicas de esta aplicación se mantienen aquí. Los componentes compartidos de código abierto de Core deben conservar su versionado independiente y referenciarse mediante el [catálogo central de Core](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.md) en lugar de copiarse en este módulo.

## Trabajo existente

El repositorio personal NextLife contiene un [espacio de trabajo existente para la aplicación NextStorage](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage). Sirve de referencia para una evaluación y migración posteriores; **su código fuente y configuración no se han copiado aquí**. Revisa las dependencias, licencias, privacidad y secretos antes de cualquier migración.

**Estado:** Implementación piloto independiente 0.1; no se han aprobado la producción ni las integraciones en vivo.

## Piloto implementado

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) es el único motor de almacenamiento; no se migra un sistema anterior.
- Intenciones de carga protegidas, SHA-256 y análisis acotado de PDF/PNG/JPEG, cuarentena dependiente de ClamAV, referencias inmutables de alcance limitado y descargas verificadas.
- La identidad confidencial de origen de NextVote está vinculada al inquilino mediante JWT de NextID y permisos NextRole; el origen debe validar la autorización sobre el recurso en cada llamada. Sin acceso desde navegador ni URL directas de S3.
- Metadatos persistentes en SQLite, estado fiable por archivo y métricas agregadas privadas; las operaciones corresponden a NextMonitor. Empaquetado Docker con configuración privada de NextConfig.
- Ejecuta `npm test`. Pasaron nueve pruebas sintéticas locales; CI usa SeaweedFS real. [Implementación y API](docs/IMPLEMENTATION.md). Siguen pendientes NextVote/NextDesign en vivo, conservación, carga multiparte, copias y restauración coordinadas, revisión de seguridad independiente y despliegue.
