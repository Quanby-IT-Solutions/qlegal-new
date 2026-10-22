import 'dart:async';

import 'package:flutter/foundation.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';

/// Where the user was when their session ended (FR-AU-04).
///
/// FR-AU-04 requires the user to be returned "to the prior context with in-progress data
/// preserved". Two halves: *where* they were, which is this, and *what they typed*, which
/// is FND-6's `DraftStore`. Kept apart because the route survives a process death and the
/// draft has to be written to disk to do the same.
@immutable
class ReturnPath {
  const ReturnPath({required this.route, this.stepId});

  final String route;

  /// The FND-6 draft key, so the screen can rehydrate what was typed.
  final String? stepId;

  @override
  bool operator ==(Object other) =>
      other is ReturnPath && other.route == route && other.stepId == stepId;

  @override
  int get hashCode => Object.hash(route, stepId);
}

/// What the app knows about the user's session.
enum SessionStatus {
  /// Still working out whether there is one. The launch state.
  unknown,

  /// A valid session exists. FR-AU-01: the app simply opens.
  active,

  /// Approaching expiry — the SF-23 warning window. FND-6 renders it.
  expiring,

  /// Ended. [SessionController.returnPath] holds where to come back to.
  expired,

  /// Signed out deliberately. Nothing to come back to.
  signedOut,
}

/// The session lifecycle (FR-AU-01, FR-AU-04, FR-AU-05).
///
/// D-02 names "a single `AuthNotifier` owned by AUTH-1; every guarded route reads it,
/// nothing else reads the token store directly". This is that notifier.
///
/// The clock is injected. Session expiry is the one piece of app logic where "it worked
/// when I tested it" and "it works at 3am in a different timezone" genuinely diverge, and
/// a test that has to wait ten real minutes is a test nobody runs.
class SessionController extends ChangeNotifier {
  SessionController({
    required TokenStore store,
    required AuthClient client,
    required SignOutPurge purge,
    required LocalDataOwner owner,
    DateTime Function()? clock,
    this.warnBefore = const Duration(minutes: 2),
  }) : _store = store,
       _client = client,
       _purge = purge,
       _owner = owner,
       _now = clock ?? DateTime.now;

  final TokenStore _store;
  final AuthClient _client;
  final SignOutPurge _purge;

  /// Who the data already on this device belongs to (`QA-HOME-1` F2). Required rather than
  /// optional: a construction that forgets it is a construction with the leak back.
  final LocalDataOwner _owner;
  final DateTime Function() _now;

  /// How long before expiry the user is warned. FND-6 owns the warning surface itself
  /// (SF-23); this decides when it is due.
  final Duration warnBefore;

  Session? _session;
  SessionStatus _status = SessionStatus.unknown;
  ReturnPath? _returnPath;

  Session? get session => _session;
  SessionStatus get status => _status;

  /// Where to send the user after they sign in again (FR-AU-04).
  ReturnPath? get returnPath => _returnPath;

  /// FR-AU-01: a returning user with a valid session is not asked to authenticate.
  bool get isAuthenticated =>
      _status == SessionStatus.active || _status == SessionStatus.expiring;

  /// Reads persisted state at launch. FR-AU-01's "the app simply opens".
  Future<void> restore() async {
    final Session? stored = await _store.read();
    if (stored == null) {
      _set(SessionStatus.signedOut, session: null);
      return;
    }
    // **So an install that predates the owner marker still gets the check.** A device
    // already signed in when this shipped has cached documents and nothing claiming them,
    // and an unclaimed cache is compared against nobody. Recording the restored session's
    // account on the next launch is what makes the sign-in after it comparable.
    await _owner.record(stored.accountReference);
    if (stored.isExpiredAt(_now())) {
      // The token is useless, but the *account* is still the one to come back to, so the
      // session is not deleted here — sign-out is a deliberate act and this was not one.
      _session = stored;
      _set(SessionStatus.expired);
      return;
    }
    _session = stored;
    _set(_statusFor(stored));
  }

  /// Records a session the app has just been issued (AC 6, and ordinary sign-in).
  ///
  /// **Every new session in the app passes through here**, which is why the change-of-user
  /// check lives here rather than on the sign-in screen (`QA-HOME-1` F2). Sign-in, the
  /// Google exchange, the emailed-code exchange, the registrar's freshly created account
  /// and [renew] all call this; a check on any one of them would be a check the other four
  /// skip, and skipping is exactly how the defect was reached — the purge existed and was
  /// bound to the sign-out *action*, so an expired session, a shared handset or a tap on
  /// Sign Up inherited the previous account's cached documents.
  ///
  /// **Before the session is written, not after.** The purge has to finish while the app is
  /// still unauthenticated, because the moment the session is live the router moves and
  /// `DocumentListController` answers from the cache. Reacting to the session afterwards
  /// leaves a window in which the previous account's document titles are on screen, which
  /// is the defect with a shorter duration rather than without it.
  Future<void> adopt(Session session) async {
    await _purgeIfTheAccountChanged(session.accountReference);
    await _store.write(session);
    _session = session;
    // **The return path deliberately survives this** (`WN-120`). FR-AU-04's whole promise is
    // that signing in again puts the user back where expiry interrupted them, and the only
    // moment that can happen is immediately after a session is adopted. Clearing it here
    // discarded the answer one instruction before it was needed; [takeReturnPath] clears it
    // when it is used instead.
    _set(_statusFor(session));
  }

  /// Where to resume, **once**.
  ///
  /// Returns the recorded place and forgets it, so one interruption buys one return: a user
  /// who signs in, wanders off and signs in again a week later is not silently teleported
  /// into last week's half-finished form.
  ReturnPath? takeReturnPath() {
    final ReturnPath? path = _returnPath;
    _returnPath = null;
    return path;
  }

  /// Remembers where the user was, so expiry can return them (FR-AU-04).
  ///
  /// Called by the route shell as navigation happens, not by screens: a screen that
  /// forgets is a user who signs back in and lands on the home page having lost their
  /// place, which is the outcome FR-AU-04 exists to prevent.
  void markLocation(ReturnPath path) {
    if (_status == SessionStatus.expired) return;
    _returnPath = path;
  }

  /// Re-evaluates against the clock. Cheap; call on resume and before guarded work.
  void refreshStatus() {
    final Session? current = _session;
    if (current == null) return;
    if (_status == SessionStatus.signedOut) return;
    _set(_statusFor(current));
  }

  /// Exchanges the refresh token for a new session (SF-23's extension, and 401 recovery).
  ///
  /// Returns whether it worked. A failure is not thrown at the caller: every call site is
  /// a place where the honest outcome is "you are signed out", and an exception there
  /// would become a crash on a background timer.
  Future<bool> renew() async {
    final Session? current = _session;
    if (current == null) return false;
    try {
      final Session renewed = await _client.refresh(current.refreshToken);
      // **A renewal that rotates no cookie keeps the one we hold** (`WN-301`).
      //
      // `AuthClient.refresh` takes a token, so a cookie-only backend's renewal comes back
      // with no cookie on it — and adopting that verbatim would replace a working
      // credential with an empty one, signing the user out on the first renewal instead
      // of the expiry it exists to prevent. A rotated cookie, when the server sends one,
      // is already on `renewed` and wins.
      await adopt(
        renewed.hasSessionCookie
            ? renewed
            : renewed.copyWith(sessionCookie: current.sessionCookie),
      );
      return true;
    } on Object {
      _set(SessionStatus.expired);
      return false;
    }
  }

  /// The server rejected the credential we hold, so the session is over (`WN-124`).
  ///
  /// Distinct from [signOut] in the two ways that matter to the user. The return path
  /// **survives**, because they did not ask for this and are coming back to the screen
  /// they were on. And the device is **not** purged: SEC-05's purge is the consequence of
  /// a deliberate sign-out, and wiping a user's drafts because their session timed out
  /// while they made coffee would destroy work they never chose to abandon. The token
  /// itself is cleared, so the next launch cannot resurrect a credential the server has
  /// already refused.
  ///
  /// Idempotent. A screen that fires five requests at once gets five 401s back.
  Future<void> expire() async {
    if (_status == SessionStatus.expired ||
        _status == SessionStatus.signedOut) {
      return;
    }
    _session = null;
    await _store.clear();
    _set(SessionStatus.expired);
  }

  /// Signs out and purges (FR-AU-05, SEC-05).
  ///
  /// **The local purge runs whether or not the server call succeeds**, and the server call
  /// is attempted first. Reversing that order — purge, then revoke — throws away the
  /// refresh token needed to revoke, leaving a live session on the server that nothing can
  /// now end.
  Future<void> signOut() async {
    final Session? current = _session;
    if (current != null) {
      try {
        await _client.revoke(current.refreshToken);
      } on Object {
        // Recorded by the caller if it matters; never a reason to leave material on the
        // device. A user who asked to be signed out is signed out.
      }
    }
    // **The sign-out completes even if the purge does not** (`WN-099`).
    //
    // `SignOutPurge.run` attempts every step and then rethrows the first failure, so that a
    // partial purge is reported rather than hidden. That contract is right, and letting the
    // exception escape from here was not: `_session` stayed set, the status stayed active,
    // and the user who had just asked to be signed out remained signed in — with the
    // confirmation dialog having told them their data was being cleared.
    //
    // The same principle the `revoke` catch above states: a user who asked to be signed out
    // is signed out. The failure is still raised, after the session is gone.
    Object? purgeError;
    StackTrace? purgeStack;
    try {
      await _purge.run();
    } on Object catch (error, stack) {
      purgeError = error;
      purgeStack = stack;
    }
    // **After the purge, and outside its error handling.** The marker says who the local
    // data belongs to; once the purge has emptied what it names, nobody owns what is left.
    // Clearing it before the purge would claim that while the data was still there.
    try {
      await _owner.clear();
    } on Object catch (error, stack) {
      purgeError ??= error;
      purgeStack ??= stack;
    }

    _session = null;
    _returnPath = null;
    _set(SessionStatus.signedOut);

    // **Legible, because the last report could not be read** (`WN-153`). A sign-out that
    // half-completes looks exactly like one that worked: the dialog closes either way. This
    // says which, and the `[messages] channel closed` line that follows it says the rest of
    // the app noticed. Debug-only, through the SEC-03 seam — no identifier, no token.
    QDiagnostics.debugPrint(
      '[session] signed out'
      '${purgeError == null ? '' : ' — purge failed, reporting after'}',
    );

    if (purgeError != null) {
      Error.throwWithStackTrace(purgeError, purgeStack ?? StackTrace.current);
    }
  }

  /// Clears the departing account's local data when a different account signs in.
  ///
  /// **A failure here never fails the sign-in.** `SignOutPurge` attempts every step and
  /// then reports the first error, which is the right contract for sign-out, where the
  /// user is waiting to be told. Here the user is signing in, the purge has already run
  /// everything it could, and turning a half-cleared cache into "sign-in failed" would
  /// leave them at the login screen with a session the server has already issued. It is
  /// recorded instead, through the SEC-03 seam, with no identifier and no token.
  Future<void> _purgeIfTheAccountChanged(String incoming) async {
    final String? recorded = await _owner.read();
    if (LocalDataOwner.isDifferentAccount(
      recorded: recorded,
      incoming: incoming,
    )) {
      try {
        await _purge.runForUserChange();
      } on Object catch (error) {
        QDiagnostics.debugPrint(
          '[session] a new account signed in and clearing the previous one\'s '
          'local data failed: $error',
        );
      }
    }
    await _owner.record(incoming);
  }

  SessionStatus _statusFor(Session session) {
    final DateTime now = _now();
    if (session.isExpiredAt(now)) return SessionStatus.expired;
    if (session.expiresWithin(warnBefore, now: now)) {
      return SessionStatus.expiring;
    }
    return SessionStatus.active;
  }

  void _set(SessionStatus next, {Session? session}) {
    if (session != null) _session = session;
    if (_status == next) return;
    _status = next;
    notifyListeners();
  }
}
