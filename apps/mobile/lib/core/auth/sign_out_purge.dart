import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/draft_store.dart';

/// Everything sign-out has to remove (FR-AU-05, SEC-05).
///
/// FR-AU-05 requires "all local session material, cached documents and tokens" to be
/// cleared. That is three different owners, and the failure mode is that each clears its
/// own and nobody clears the one nobody remembered. So the purge is a single object with
/// an explicit list, and adding a new kind of local data means adding it here — visible in
/// a diff — rather than hoping its owner noticed.
///
/// **Deliberately not `deleteAll()` on the vault.** Wiping the whole store would clear
/// FND-6's drafts too, which is the right outcome reached the wrong way: by accident
/// rather than by intent, and silently taking a future owner's data with it.
///
/// **Two events, one list each** (`QA-HOME-1` F2). Sign-out is not the only moment the
/// person holding the phone changes; a different account signing in is another, and it
/// arrives *while that new person is mid-flow*. So the steps are split by which events
/// they answer rather than duplicated into a second object that would drift from this one:
/// [extraPurges] runs on sign-out, [accountDataPurges] runs on sign-out **and** on a change
/// of signed-in account. [run] is every step, so sign-out behaviour is unchanged.
class SignOutPurge {
  const SignOutPurge({
    required this.tokens,
    required this.drafts,
    this.extraPurges = const <Future<void> Function()>[],
    this.accountDataPurges = const <Future<void> Function()>[],
  });

  final TokenStore tokens;

  /// In-progress form input (NFR-OFF-03). Cleared on sign-out because an onboarding draft
  /// holds the user's name, email and identity answers (SEC-05).
  final DraftStore drafts;

  /// **Sign-out only.** Anything a later ticket adds that describes *this device's own
  /// first-run flow* rather than an account: the onboarding-complete flag, ONB-3's chosen
  /// intent, OBS-1's consent decision, ONB-11's resume point.
  ///
  /// These are excluded from [runForUserChange] on purpose. A new account's session is
  /// adopted **in the middle of Annex A** — `YourEmailRoute`'s registrar creates the
  /// account and hands the session straight to `SessionController.adopt`, and
  /// `resolveSignUpHandOff` then reads the intent chosen two screens earlier to decide
  /// where the user lands. Clearing them at that instant would destroy the input of the
  /// person signing in, which is not what the invariant asks for: the invariant is that one
  /// user never sees another's data, and a sign-up's own half-finished answers are its own.
  final List<Future<void> Function()> extraPurges;

  /// **Sign-out and any change of signed-in account.** State that was fetched for, or
  /// issued to, one account: DOC-2's cached list, DEL-1's downloaded documents, NOT-1's
  /// stored messages and device token, and the kept-alive providers holding them.
  ///
  /// Everything here can only exist once a session does, which is what makes it safe to
  /// clear at the moment a session is adopted: nothing in this list can be the work of the
  /// user who is signing in.
  final List<Future<void> Function()> accountDataPurges;

  /// Clears everything, and **does not stop at the first failure**.
  ///
  /// A purge that aborts halfway leaves a user who asked to be signed out with some of
  /// their data still on the device and no indication of which. Every step runs; the
  /// first error is rethrown afterwards so the caller still learns it failed.
  Future<void> run() => _runAll(<Future<void> Function()>[
    tokens.clear,
    drafts.clearAll,
    ...extraPurges,
    ...accountDataPurges,
  ]);

  /// Clears what belongs to the account that is leaving, when a *different* one signs in.
  ///
  /// **The session material is not touched**, because the caller is in the act of
  /// establishing a new one, and neither is anything in [extraPurges] — see the field docs
  /// for why each list answers the event it does. Same all-steps-run contract as [run].
  Future<void> runForUserChange() => _runAll(accountDataPurges);

  Future<void> _runAll(List<Future<void> Function()> steps) async {
    Object? firstError;
    StackTrace? firstStack;

    for (int i = 0; i < steps.length; i++) {
      try {
        await steps[i]();
      } on Object catch (error, stack) {
        // **Which step, not only that one failed** (MQA-9). The caller can only say
        // "some information couldn't be removed", and with every step behind one catch
        // the device log could not say which. The type and position only, through the
        // SEC-03 seam: an error's message can carry a path or a key.
        QDiagnostics.debugPrint(
          '[session] purge step ${i + 1}/${steps.length} failed: ${error.runtimeType}',
        );
        firstError ??= error;
        firstStack ??= stack;
      }
    }

    if (firstError != null) {
      Error.throwWithStackTrace(firstError, firstStack ?? StackTrace.current);
    }
  }
}
