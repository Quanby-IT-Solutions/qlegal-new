/// The LOC-1 localisation spine.
///
/// One import for every screen: `package:mobile/core/l10n/l10n.dart`.
///
/// NFR-LOC-01 requires the localisation architecture to be "in place **before** the first
/// product screen is built, so that no screen is ever authored with embedded strings", and
/// `scripts/mobile/string-lint.mjs` fails the build on any display string that does not
/// come through here.
library;

import 'package:flutter/widgets.dart';

import 'package:mobile/core/l10n/generated/app_localizations.dart';

export 'package:mobile/core/l10n/app_locales.dart';
export 'package:mobile/core/l10n/generated/app_localizations.dart';
export 'package:mobile/core/l10n/locale_provider.dart';
export 'package:mobile/core/l10n/ph_formats.dart';

/// The string catalogue for the ambient locale.
///
/// `context.l10n.onbWelcomeAction` rather than `AppL10n.of(context)!.onbWelcomeAction`.
/// The shorter form is the one people actually use, which is what makes the lint's
/// zero-tolerance rule reasonable rather than annoying.
extension AppL10nContext on BuildContext {
  AppL10n get l10n => AppL10n.of(this);
}
