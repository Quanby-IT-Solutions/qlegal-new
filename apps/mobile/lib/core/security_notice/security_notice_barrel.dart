/// The FND-5 data-security notice.
///
/// One import: `package:mobile/core/security_notice/security_notice_barrel.dart`.
///
/// ONB-7 consumes [QSecurityNotice] adjacent to its consent capture (FR-ON-07). **ONB-7
/// owns FR-ON-07 and SEC-08**; FND-5 supplies the component and the explainer shell and
/// claims neither row.
library;

export 'package:mobile/core/security_notice/security_content.dart';
export 'package:mobile/core/security_notice/security_explainer.dart';
export 'package:mobile/core/security_notice/security_notice.dart';
