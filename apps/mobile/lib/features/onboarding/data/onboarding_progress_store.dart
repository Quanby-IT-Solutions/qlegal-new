import 'dart:convert';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

/// Everything about *where the user is* that has to survive the app dying (FR-ON-RES-01,
/// FR-ON-RES-03, FR-ON-RES-05).
///
/// **In the vault, not in preferences.** FND-6 put drafts there because they hold the
/// user's name and identity answers; the same argument applies here for a different
/// reason. An invitation reference is a capability — whoever holds it can open the
/// document it points at — and shared preferences is a plist an unencrypted backup copies
/// in clear.
///
/// **A third namespace in the same vault**, following [DraftStore]'s precedent and D-02's
/// rule: this never reads or writes an `auth_` key or a `draft_` one. The sign-out purge
/// clears it, because a user who signs out on a shared handset must not leave the next
/// person a route back into a half-finished verification.
class OnboardingProgressStore {
  const OnboardingProgressStore(this._storage);

  final SecureKeyValueStore _storage;

  static const String prefix = 'onboarding_';

  static const String furthestStepKey = '${prefix}furthest_step';
  static const String invitationKey = '${prefix}invitation';
  static const String interruptedActionKey = '${prefix}interrupted_action';

  // ---------------------------------------------------------------- progress

  /// The furthest Annex A screen the user has reached.
  ///
  /// Returns `null` for "never started" *and* for a value this build does not recognise.
  /// A name written by a build with a different screen list is not a step here, and
  /// guessing at the nearest one resumes someone on a screen they have never seen.
  Future<OnboardingStep?> readFurthestStep() async =>
      OnboardingStep.fromWireName(await _storage.read(furthestStepKey));

  /// Records [step] if it is further than what is stored.
  ///
  /// Monotonic by construction rather than by discipline at the call site: every screen
  /// records itself on mount, and Back is a normal way to move around Annex A. Without
  /// this, tapping Back on screen 6 to re-read screen 5 would move the resume point
  /// backwards and cost the user screen 6 on the next launch.
  Future<void> recordStep(OnboardingStep step) async {
    final OnboardingStep? current = await readFurthestStep();
    if (current != null && current.isAtOrAfter(step)) return;
    await _storage.write(furthestStepKey, step.wireName);
  }

  Future<void> clearProgress() => _storage.delete(furthestStepKey);

  // -------------------------------------------------------------- invitation

  Future<void> saveInvitation(InvitationContext invitation) =>
      _storage.write(invitationKey, jsonEncode(invitation.toJson()));

  /// The stored invitation, or `null` if there is none, it is unreadable, or it has aged
  /// out ([InvitationContext.lifetime]).
  ///
  /// An expired or corrupt record deletes itself on read. Leaving it would mean the next
  /// read makes the same decision again, and on iOS — where the Keychain outlives the app
  /// — "the next read" can be a different person's install.
  ///
  /// **Nothing is deleted when there was nothing there**, and that distinction is not
  /// pedantry. A read that starts before a write and finishes after it would otherwise
  /// delete the record the write had just made — a lost invitation, produced by two
  /// operations that were each individually correct. NAV-1 hit exactly this with the
  /// interrupted action below.
  Future<InvitationContext?> readInvitation({DateTime? now}) async {
    final Map<String, String> raw = await _readMap(invitationKey);
    if (raw.isEmpty) return null;

    final InvitationContext? invitation = InvitationContext.fromJson(raw);
    if (invitation == null) {
      await clearInvitation();
      return null;
    }
    if (invitation.hasExpiredAt(now ?? DateTime.now())) {
      await clearInvitation();
      return null;
    }
    return invitation;
  }

  Future<void> clearInvitation() => _storage.delete(invitationKey);

  // ------------------------------------------------------- interrupted action

  Future<void> saveInterruptedAction(InterruptedAction action) =>
      _storage.write(interruptedActionKey, jsonEncode(action.toJson()));

  /// See [readInvitation] on why an absent record is not deleted.
  Future<InterruptedAction?> readInterruptedAction({DateTime? now}) async {
    final Map<String, String> raw = await _readMap(interruptedActionKey);
    if (raw.isEmpty) return null;

    final InterruptedAction? action = InterruptedAction.fromJson(raw);
    if (action == null) {
      await clearInterruptedAction();
      return null;
    }
    if (action.hasExpiredAt(now ?? DateTime.now())) {
      await clearInterruptedAction();
      return null;
    }
    return action;
  }

  Future<void> clearInterruptedAction() =>
      _storage.delete(interruptedActionKey);

  // ------------------------------------------------------------------- purge

  /// Removes everything in this namespace, by prefix rather than by listing the keys.
  ///
  /// The same reasoning as [DraftStore.clearAll]: a purge that enumerates known keys
  /// misses the one added after it was written, and the miss is silent.
  Future<void> clearAll() async {
    final Map<String, String> all = await _storage.readAll();
    for (final String key in all.keys) {
      if (key.startsWith(prefix)) await _storage.delete(key);
    }
  }

  Future<Map<String, String>> _readMap(String key) async {
    final String? raw = await _storage.read(key);
    if (raw == null || raw.isEmpty) return const <String, String>{};
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map) return const <String, String>{};
      return <String, String>{
        for (final MapEntry<Object?, Object?> entry in decoded.entries)
          if (entry.key is String && entry.value is String)
            entry.key! as String: entry.value! as String,
      };
    } on FormatException {
      return const <String, String>{};
    }
  }
}
