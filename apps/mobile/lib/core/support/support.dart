/// The FND-4 support spine.
///
/// One import: `package:mobile/core/support/support.dart`.
///
/// SF-27 makes one-tap human help a 100%-of-screens acceptance criterion, audited by
/// screen inventory (AC-F-06). [SupportScope] is mounted once at the app root so screens
/// inherit it; `scripts/mobile/support-coverage.mjs` verifies that they did.
library;

export 'package:mobile/core/support/open_popups.dart';
export 'package:mobile/core/support/support_contact.dart';
export 'package:mobile/core/support/support_context.dart';
export 'package:mobile/core/support/support_controller.dart';
export 'package:mobile/core/support/support_scope.dart';
export 'package:mobile/core/support/support_sheet.dart';
export 'package:mobile/core/support/support_site.dart';
