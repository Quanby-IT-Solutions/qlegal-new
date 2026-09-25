/// AUTH-1 — session lifecycle and secure storage.
///
/// The sign-in *screen* awaits DSG-1 approval and the bearer *transport* awaits the
/// backend contract; everything between them is here. See
/// `docs/design/auth-1-session-layer.md`.
library;

export 'package:mobile/core/auth/auth_client.dart';
export 'package:mobile/core/auth/auth_provider.dart';
export 'package:mobile/core/auth/biometric_unlock.dart';
export 'package:mobile/core/auth/local_data_owner.dart';
export 'package:mobile/core/auth/session.dart';
export 'package:mobile/core/auth/session_controller.dart';
export 'package:mobile/core/auth/sign_out_purge.dart';
export 'package:mobile/core/auth/token_store.dart';
