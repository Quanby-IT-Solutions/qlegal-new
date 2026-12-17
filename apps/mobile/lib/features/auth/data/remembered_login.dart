import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/core/shell/shell_provider.dart';

/// "Remember me" on the Login screen, client-side only.
///
/// The backend has no remember-me concept (a session already persists until sign-out),
/// so the box remembers the **email address** and fills it in next time. Kept outside
/// the draft namespace on purpose: [DraftStore.clearAll] runs on sign-out, and the
/// point of remembering is surviving it. The password is never stored.
class RememberedLogin {
  const RememberedLogin(this._storage);

  final SecureKeyValueStore _storage;

  static const String key = 'auth_remembered_email';

  /// The remembered address, or null when there is none or the vault is unreadable.
  Future<String?> read() async {
    try {
      final String? value = await _storage.read(key);
      return value == null || value.trim().isEmpty ? null : value;
    } on Object catch (error) {
      QDiagnostics.debugPrint('[login] remembered email unreadable: $error');
      return null;
    }
  }

  Future<void> remember(String email) =>
      _guard(() => _storage.write(key, email));

  Future<void> forget() => _guard(() => _storage.delete(key));

  Future<void> _guard(Future<void> Function() step) async {
    try {
      await step();
    } on Object catch (error) {
      QDiagnostics.debugPrint('[login] remember-me write failed: $error');
    }
  }
}

final Provider<RememberedLogin> rememberedLoginProvider =
    Provider<RememberedLogin>(
      (Ref ref) => RememberedLogin(ref.watch(draftSecureStorageProvider)),
    );
