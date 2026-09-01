import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/shell/draft_store.dart';

/// What happened when the user took the Google shortcut (`WN-093`).
sealed class ShortcutOutcome {
  const ShortcutOutcome();
}

/// Signed in. The session is adopted and the name is stored; go to ONB-7.
final class ShortcutTaken extends ShortcutOutcome {
  const ShortcutTaken();
}

/// The user backed out of the account sheet. Nothing to report and nothing to fix.
final class ShortcutCancelled extends ShortcutOutcome {
  const ShortcutCancelled();
}

/// Google or the exchange could not complete. The screen says so and stays put.
final class ShortcutFailed extends ShortcutOutcome {
  const ShortcutFailed();
}

/// Signing in with Google instead of typing screens 4, 5 and 6 (`WN-093`).
///
/// **One implementation, two screens.** ONB-4 and ONB-5 both offer this, and the sequence —
/// identify, exchange, adopt, remember the name — is identical from both. Two copies of an
/// auth flow is two places for them to drift, and the half that drifts is always the one
/// nobody is looking at.
class GoogleOnboardingShortcut {
  const GoogleOnboardingShortcut({
    required GoogleIdentityProvider identity,
    required AuthClient authClient,
    required SessionController session,
    required DraftStore drafts,
  }) : _identity = identity,
       _authClient = authClient,
       _session = session,
       _drafts = drafts;

  final GoogleIdentityProvider _identity;
  final AuthClient _authClient;
  final SessionController _session;
  final DraftStore _drafts;

  /// The draft ONB-4 writes. Shared so the two paths produce one shape.
  static const String nameDraftId = 'onb_your_name';
  static const String firstNameKey = 'firstName';
  static const String lastNameKey = 'lastName';

  Future<ShortcutOutcome> take() async {
    final GoogleIdentity identity = await _identity.identify();

    switch (identity) {
      case GoogleIdentityCancelled():
        return const ShortcutCancelled();
      case GoogleIdentityUnavailable():
        return const ShortcutFailed();
      case GoogleIdentityToken(
        :final String idToken,
        :final String? displayName,
      ):
        try {
          final Session session = await _authClient.exchangeGoogleIdToken(
            idToken,
          );
          // AUTH-1 owns what a session is and where it is kept; this only hands it over.
          await _session.adopt(session);
          await _rememberName(displayName);
          return const ShortcutTaken();
        } on Object catch (error, stack) {
          // **Everything after a successful exchange used to fail identically** (`WN-168`).
          //
          // A rejected token, a Keychain that refused the session and a draft store that
          // could not save the name all became one `ShortcutFailed`, shown as one sentence
          // and written nowhere. The exchange is the part that talks to a server, so its
          // failure at least appears in a server log; these two fail entirely on the device
          // and left no trace anywhere.
          QDiagnostics.debugPrint(
            '[google] the shortcut failed after the exchange: $error',
          );
          QDiagnostics.debugPrint(
            '[google] at: ${stack.toString().split('\n').take(4).join(' | ')}',
          );
          return const ShortcutFailed();
        }
    }
  }

  /// Stores the Google name — **without overwriting one the user typed**.
  ///
  /// ONB-5 offers this shortcut too, and a user can reach it having already filled in
  /// screen 4. Their own answer is the better one: they chose it, and Google's is a
  /// convenience for someone who has not answered yet. Overwriting would silently replace
  /// a name somebody deliberately entered — including the corrections people make precisely
  /// because their legal name is not what Google shows.
  Future<void> _rememberName(String? displayName) async {
    final String full = (displayName ?? '').trim();
    if (full.isEmpty) return;

    final Map<String, String> existing = await _drafts.read(nameDraftId);
    if ((existing[firstNameKey] ?? '').trim().isNotEmpty) return;

    // **Split at the last space, not parsed.** Wrong for some names and right for most,
    // and only ever a prefill: SET-1 lets the user correct it, and a name with no space is
    // stored whole rather than guessed at.
    final int cut = full.lastIndexOf(' ');
    await _drafts.save(nameDraftId, <String, String>{
      firstNameKey: cut == -1 ? full : full.substring(0, cut).trim(),
      lastNameKey: cut == -1 ? '' : full.substring(cut + 1).trim(),
    });
  }
}
