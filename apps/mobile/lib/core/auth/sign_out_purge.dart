import 'package:mobile/core/auth/token_store.dart';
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
class SignOutPurge {
  const SignOutPurge({
    required this.tokens,
    required this.drafts,
    this.extraPurges = const <Future<void> Function()>[],
  });

  final TokenStore tokens;

  /// In-progress form input (NFR-OFF-03). Cleared on sign-out because an onboarding draft
  /// holds the user's name, email and identity answers (SEC-05).
  final DraftStore drafts;

  /// Anything a later ticket adds — the analytics consent decision (OBS-1), the cached
  /// document list (DOC-2), downloaded notarised documents (DEL-1). Injected rather than
  /// imported so this stays free of dependencies on tickets that do not exist yet.
  final List<Future<void> Function()> extraPurges;

  /// Clears everything, and **does not stop at the first failure**.
  ///
  /// A purge that aborts halfway leaves a user who asked to be signed out with some of
  /// their data still on the device and no indication of which. Every step runs; the
  /// first error is rethrown afterwards so the caller still learns it failed.
  Future<void> run() async {
    Object? firstError;
    StackTrace? firstStack;

    Future<void> attempt(Future<void> Function() step) async {
      try {
        await step();
      } on Object catch (error, stack) {
        firstError ??= error;
        firstStack ??= stack;
      }
    }

    await attempt(tokens.clear);
    await attempt(drafts.clearAll);
    for (final Future<void> Function() extra in extraPurges) {
      await attempt(extra);
    }

    if (firstError != null) {
      Error.throwWithStackTrace(firstError!, firstStack ?? StackTrace.current);
    }
  }
}
