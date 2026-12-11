[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [العربية](README.ar.md) · [Kurmancî](README.ku.md) · [Español](README.es.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

# NextStorage

> تم إعداد هذا المستودع الخاص استنادًا إلى مواصفات إطار العمل. يتطلب التنفيذ والإصدار والجاهزية التشغيلية مراجعة مستقلة. وتُحفظ المواد الأصلية وسجلها في إطار العمل.
>
> [المواصفات المصدرية](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextStorage/README.ar.md) · [التخطيط والتحليل](https://github.com/human-centered-computing/nextroadmap/tree/main/NextStorage)

> **معيار لغة README:** اللغة الإنجليزية هي اللغة المرجعية والاحتياطية. يمكن اختيار اللغات الثماني أعلاه. [سياسة HCC](https://github.com/human-centered-computing/.github/blob/main/POLICIES.md#10-multilingual-and-universal-design)

## المستودع واعتماديات الوحدات

- **مستودع المنتج المستقل:** [NextStorage](https://github.com/human-centered-computing/nextstorage)
- [دليل مستودعات إطار العمل](https://github.com/human-centered-computing/nextlife-framework/blob/main/README.ar.md)

**الوحدات والمستودعات المرتبطة (مراجع تصميمية وليست دليلًا على تكامل عامل):**

- [NextID](https://github.com/human-centered-computing/nextid) · [مواصفات إطار العمل](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextID/README.ar.md)
- [NextRole](https://github.com/human-centered-computing/nextrole) · [مواصفات إطار العمل](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextRole/README.ar.md)
- [NextArchive](https://github.com/human-centered-computing/nextarchive) · [مواصفات إطار العمل](https://github.com/human-centered-computing/nextlife-framework/blob/main/NextArchive/README.ar.md)

## الغرض

NextStorage هو مساحة عمل تطبيق ضمن NextLife مخصصة لـتخزين الملفات والكائنات وأذونات التخزين وتسليم المحتوى بصورة آمنة.

## معايير التصميم والقبول (مقترحة)

حدّد ملكية الكائنات وقواعد الوصول والتشفير ودورة الحياة والنسخ الاحتياطي والاستعادة المتحقق منها. لا تضع الأسرار أو الملفات الحساسة غير المقيدة في التخزين العام.

## الهندسة المعمارية

تندرج هنا الإعدادات والواجهات والتكاملات الخاصة بالتطبيق. يجب أن تبقى مكونات Core المشتركة مفتوحة المصدر ذات إصدارات مستقلة، وأن تتم الإشارة إليها عبر [دليل Core المركزي](https://github.com/human-centered-computing/nextlife-framework/blob/main/Core/README.md) بدلًا من نسخها إلى هذه الوحدة.

## العمل الحالي

يحتوي مستودع NextLife الشخصي على [مساحة عمل تطبيق NextStorage القائمة](https://github.com/muratdelen/NextLife/tree/main/apps/NextStorage). وهي مرجع للتقييم والترحيل لاحقًا؛ **لم يُنسخ كودها المصدري أو إعداداتها إلى هنا بعد**. راجع التبعيات والتراخيص والخصوصية والأسرار قبل أي ترحيل.

**الحالة:** تنفيذ تجريبي مستقل 0.1؛ لم تتم الموافقة على الإنتاج أو التكاملات الحية.

## التنفيذ التجريبي

- [NextStorage-Core / SeaweedFS 4.56](https://github.com/human-centered-computing/nextopensource/tree/main/Core/NextStorage-Core) هو محرك التخزين الوحيد؛ لا ترحيل للبيانات القديمة.
- طلبات رفع محمية، SHA-256 وفحص محدود لنوع PDF/PNG/JPEG، حجر يعتمد على ClamAV، مراجع ثابتة محددة النطاق وتنزيل متحقق منه.
- هوية خدمة NextVote سرية مرتبطة بالمؤسسة عبر NextID JWT وإذن NextRole؛ يجب على المصدر التحقق من إذن المورد الحالي في كل طلب. لا وصول من المتصفح أو روابط S3 مباشرة.
- بيانات وصفية دائمة في SQLite وحالة ملف حقيقية ومقاييس مجمعة خاصة؛ التشغيل من مسؤولية NextMonitor. حزمة Docker بإعدادات NextConfig الخاصة.
- شغّل `npm test`. نجحت تسعة اختبارات اصطناعية محلية؛ يتضمن CI اختبار SeaweedFS حقيقياً. [التنفيذ وواجهة API](docs/IMPLEMENTATION.md). تكامل NextVote/NextDesign الحي والاحتفاظ والرفع متعدد الأجزاء والنسخ والاستعادة المنسقة والمراجعة الأمنية المستقلة والنشر ما زالت معلقة.
