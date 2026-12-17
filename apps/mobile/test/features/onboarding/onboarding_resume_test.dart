import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/onboarding/data/onboarding_progress_store.dart';
import 'package:mobile/features/onboarding/domain/deferred_verification.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/features/onboarding/domain/onboarding_resume.dart';
import 'package:mobile/features/onboarding/domain/onboarding_step.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// ONB-11 — FR-ON-RES-01..05, FR-GEN-07, SF-25, AC-F-04.
void main() {
  group('ONB11-T01 — the ten screens are an ordering, not a list', () {
    test('every step has a registered route, and no two share one', () {
      final Set<String> routes = <String>{
        for (final OnboardingStep step in OnboardingStep.values) step.route,
      };
      expect(routes, hasLength(OnboardingStep.values.length));
      // Sign-up is one page since the auth redesign: screens 1 to 5 became one step.
      expect(OnboardingStep.values, hasLength(6));
      expect(OnboardingStep.signUp.position, 1);
      expect(OnboardingStep.success.position, 6);
    });

    test('a route resolves to its step, and an unknown route to nothing', () {
      expect(
        OnboardingStep.forRoute(AppRoutes.verifyEmail),
        OnboardingStep.verifyEmail,
      );
      expect(OnboardingStep.forRoute('/somewhere-else'), isNull);
    });

    test('progress is stored by name, not by position', () {
      expect(OnboardingStep.signUp.wireName, 'signUp');
      expect(OnboardingStep.fromWireName('signUp'), OnboardingStep.signUp);
      // Names recorded before the auth redesign still land on the one sign-up step.
      for (final String legacy in <String>[
        'welcome',
        'howItWorks',
        'chooseOption',
        'yourName',
        'yourEmail',
      ]) {
        expect(
          OnboardingStep.fromWireName(legacy),
          OnboardingStep.signUp,
          reason: legacy,
        );
      }
      expect(
        OnboardingStep.fromWireName('4'),
        isNull,
        reason:
            'a stored ordinal becomes a different screen the moment one is inserted, and '
            'the user resumes somewhere they have never been',
      );
      expect(OnboardingStep.fromWireName(null), isNull);
    });

    test('furthest never moves backwards', () {
      expect(
        OnboardingStep.furthest(
          OnboardingStep.verifyEmail,
          OnboardingStep.signUp,
        ),
        OnboardingStep.verifyEmail,
      );
    });
  });

  group('ONB11-T02 — the server decides the stage (FR-ON-RES-01, AC-F-04)', () {
    test('a second device with no local record still lands mid-flow', () {
      final ResumePoint point = OnboardingResume.resolve(
        serverStage: ServerOnboardingStage.identityVerification,
        localFurthestStep: null,
      );
      expect(point.step, OnboardingStep.identityIntro);
      expect(point.source, ResumeSource.server);
    });

    test('local progress refines the stage but never leaves it', () {
      // Inside the stage: the device knows which of screens 7–9 they reached.
      expect(
        OnboardingResume.resolve(
          serverStage: ServerOnboardingStage.identityVerification,
          localFurthestStep: OnboardingStep.liveness,
        ).step,
        OnboardingStep.liveness,
      );

      // Ahead of the stage: the device is claiming work the server has no record of.
      expect(
        OnboardingResume.resolve(
          serverStage: ServerOnboardingStage.clientProfile,
          localFurthestStep: OnboardingStep.liveness,
        ).step,
        OnboardingStep.signUp,
        reason:
            'after a failed upload this is exactly the claim that would skip the retry',
      );

      // Behind the stage: the device has not caught up.
      expect(
        OnboardingResume.resolve(
          serverStage: ServerOnboardingStage.identityVerification,
          localFurthestStep: OnboardingStep.signUp,
        ).step,
        OnboardingStep.identityIntro,
      );
    });

    test('finished is finished, whatever the device thinks', () {
      final ResumePoint point = OnboardingResume.resolve(
        serverStage: ServerOnboardingStage.complete,
        localFurthestStep: OnboardingStep.idCapture,
      );
      expect(point.step, OnboardingStep.success);
      expect(point.isComplete, isTrue);
    });

    test('with no server answer the device answers, and says so', () {
      final ResumePoint point = OnboardingResume.resolve(
        serverStage: null,
        localFurthestStep: OnboardingStep.signUp,
      );
      expect(point.step, OnboardingStep.signUp);
      expect(
        point.source,
        ResumeSource.local,
        reason:
            'the three sources behave differently; a caller that cannot tell them apart '
            'cannot say anything honest about them',
      );
    });

    test('a first run is screen 1 and is labelled fresh, not local', () {
      final ResumePoint point = OnboardingResume.resolve(
        serverStage: null,
        localFurthestStep: null,
      );
      expect(point.step, OnboardingStep.signUp);
      expect(point.source, ResumeSource.fresh);
    });

    test('the ENP professional steps do not map to a client screen', () {
      for (final String enp in <String>[
        'professional_profile',
        'certification_course',
        'certificate_upload',
        'commission_details',
      ]) {
        expect(
          ServerOnboardingStage.fromWire(enp),
          isNull,
          reason:
              '$enp belongs to the web app; mapping it here would invent a screen',
        );
      }
      expect(
        ServerOnboardingStage.fromWire('identity_verification'),
        ServerOnboardingStage.identityVerification,
      );
    });
  });

  group('ONB11-T03 — the progress store (FR-ON-RES-01, SF-25)', () {
    late InMemorySecureStore vault;
    late OnboardingProgressStore store;

    setUp(() {
      vault = InMemorySecureStore();
      store = OnboardingProgressStore(vault);
    });

    test('recording is monotonic, so Back does not cost a screen', () async {
      await store.recordStep(OnboardingStep.verifyEmail);
      await store.recordStep(OnboardingStep.signUp);
      expect(await store.readFurthestStep(), OnboardingStep.verifyEmail);
    });

    test('an unrecognised stored step reads as no progress', () async {
      await vault.write(
        OnboardingProgressStore.furthestStepKey,
        'screenFromAnotherBuild',
      );
      expect(await store.readFurthestStep(), isNull);
    });

    test('it never writes outside its own namespace', () async {
      await store.recordStep(OnboardingStep.signUp);
      await store.saveInvitation(
        InvitationContext(
          reference: 'inv-1',
          receivedAt: DateTime.utc(2026, 8, 20),
        ),
      );
      expect(
        vault.values.keys.every(
          (String key) => key.startsWith(OnboardingProgressStore.prefix),
        ),
        isTrue,
        reason:
            'D-02: AUTH-1 owns the auth_ keys and FND-6 owns the draft_ ones — same '
            'vault, different drawer',
      );
      expect(
        vault.values.keys.any((String key) => key.startsWith('auth_')),
        isFalse,
      );
    });

    test('clearAll finds keys by prefix, including one added later', () async {
      await store.recordStep(OnboardingStep.signUp);
      await vault.write('${OnboardingProgressStore.prefix}something_new', 'x');
      await vault.write('draft_onb_your_name', 'keep me');

      await store.clearAll();

      expect(await store.readFurthestStep(), isNull);
      expect(
        vault.values.containsKey(
          '${OnboardingProgressStore.prefix}something_new',
        ),
        isFalse,
      );
      expect(
        vault.values['draft_onb_your_name'],
        'keep me',
        reason:
            'a purge that took a neighbour\'s data would be right by accident',
      );
    });
  });

  group('ONB11-T04 — the invitation survives the flow (FR-ON-RES-05)', () {
    late InMemorySecureStore vault;
    late OnboardingProgressStore store;

    setUp(() {
      vault = InMemorySecureStore();
      store = OnboardingProgressStore(vault);
    });

    test('it round-trips through a cold start', () async {
      final InvitationContext invitation = InvitationContext(
        reference: 'inv-abc',
        receivedAt: DateTime.utc(2026, 8, 20),
        source: 'deep_link',
      );
      await store.saveInvitation(invitation);

      // A new store over the same vault — the reinstall/relaunch this criterion is about.
      final OnboardingProgressStore reopened = OnboardingProgressStore(vault);
      expect(
        await reopened.readInvitation(now: DateTime.utc(2026, 8, 27)),
        invitation,
      );
    });

    test('an aged-out invitation is dropped and deleted', () async {
      await store.saveInvitation(
        InvitationContext(
          reference: 'inv-old',
          receivedAt: DateTime.utc(2026, 1),
        ),
      );

      expect(
        await store.readInvitation(now: DateTime.utc(2026, 8, 27)),
        isNull,
      );
      expect(
        vault.values.containsKey(OnboardingProgressStore.invitationKey),
        isFalse,
        reason:
            'the Keychain outlives the app on iOS — "the next read" can be a different '
            "person's install",
      );
    });

    test('a partial record is no invitation at all', () async {
      await vault.write(
        OnboardingProgressStore.invitationKey,
        '{"receivedAt":"2026-08-20T00:00:00.000Z"}',
      );
      expect(
        await store.readInvitation(now: DateTime.utc(2026, 8, 21)),
        isNull,
      );
    });

    test('the reference never reaches a log line', () {
      final InvitationContext invitation = InvitationContext(
        reference: 'inv-secret-token',
        receivedAt: DateTime.utc(2026, 8, 20),
      );
      expect(invitation.toString(), isNot(contains('inv-secret-token')));
    });

    test('an invitation without a reference cannot be built', () {
      expect(
        () => InvitationContext(reference: '', receivedAt: DateTime.utc(2026)),
        throwsA(isA<AssertionError>()),
      );
    });
  });

  group('ONB11-T05 — deferred verification returns the user (FR-ON-RES-03)', () {
    test('it resumes at screen 7, not screen 1', () {
      expect(
        DeferredVerification.entryStep,
        OnboardingStep.identityIntro,
        reason:
            'they have already given their name, their email and their intent — sending '
            'them back through those is the restart-from-zero this ticket exists to stop',
      );
    });

    test('an interrupted action outranks the Screen-3 intent', () {
      final HandOffDestination handOff = HandOffDestination.resolve(
        intentRoute: '/',
        interrupted: InterruptedAction(
          route: '/request/new/step-2',
          startedAt: DateTime.utc(2026, 8, 27),
        ),
      );
      expect(handOff.route, '/request/new/step-2');
      expect(handOff.reason, HandOffReason.interruptedAction);
    });

    test('an invitation outranks both', () {
      final HandOffDestination handOff = HandOffDestination.resolve(
        intentRoute: '/',
        invitation: InvitationContext(
          reference: 'inv-1',
          receivedAt: DateTime.utc(2026, 8, 27),
        ),
        interrupted: InterruptedAction(
          route: '/request/new',
          startedAt: DateTime.utc(2026, 8, 27),
        ),
        invitationRoute: (InvitationContext i) => '/invitation/${i.reference}',
      );
      expect(handOff.route, '/invitation/inv-1');
      expect(handOff.reason, HandOffReason.invitation);
    });

    test('with nothing outstanding, the intent decides', () {
      final HandOffDestination handOff = HandOffDestination.resolve(
        intentRoute: '/request/new',
      );
      expect(handOff.reason, HandOffReason.intent);
      expect(handOff.route, '/request/new');
    });

    test(
      'an invitation with no resolver falls through rather than being spent',
      () {
        final HandOffDestination handOff = HandOffDestination.resolve(
          intentRoute: '/request/new',
          invitation: InvitationContext(
            reference: 'inv-1',
            receivedAt: DateTime.utc(2026, 8, 27),
          ),
        );
        expect(
          handOff.reason,
          HandOffReason.intent,
          reason:
              'INV-1 has not registered a destination yet; consuming the invitation now '
              'would strand the invited signer with nothing to open',
        );
      },
    );

    test('a read that finds nothing does not delete a concurrent write', () async {
      // Found by NAV-1. `InterruptedActionController.build()` starts a read; the user taps
      // through and `remember()` writes before that read's continuation runs. The read
      // then saw an empty record and *deleted* it — destroying the write, with both
      // operations individually correct. Deleting when there was nothing there is
      // pointless on its own and harmful the moment anything else is writing.
      final InMemorySecureStore vault = InMemorySecureStore(
        readDelay: const Duration(milliseconds: 20),
      );
      final OnboardingProgressStore store = OnboardingProgressStore(vault);

      // **Relative to now, not a fixed date.** `InterruptedAction.lifetime` is one day and
      // the racing read below takes no `now`, so it judges freshness by the wall clock. A
      // hardcoded `startedAt` is therefore fresh on the day it is written and expired
      // afterwards — at which point the racing read deletes the record as stale and this
      // test fails for the calendar rather than for the race it exists to check. It did:
      // the original fixture was `2026-08-28`, and the suite began failing under load on
      // the 29th (`WN-091`).
      final DateTime startedAt = DateTime.now();

      final Future<InterruptedAction?> racingRead = store
          .readInterruptedAction();
      await store.saveInterruptedAction(
        InterruptedAction(route: '/request/new', startedAt: startedAt),
      );
      // What the overlapping read returns depends on which side of the write it lands,
      // and either answer is legitimate. What must never happen is the read taking the
      // write with it.
      await racingRead;

      expect(
        (await store.readInterruptedAction())?.route,
        '/request/new',
        reason: 'the write must survive a read that overlapped it',
      );
    });

    test('an unreadable record is still cleaned up on read', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      final OnboardingProgressStore store = OnboardingProgressStore(vault);
      await vault.write(
        OnboardingProgressStore.interruptedActionKey,
        '{"startedAt":"2026-08-28T00:00:00.000Z"}',
      );

      expect(await store.readInterruptedAction(), isNull);
      expect(
        vault.values.containsKey(OnboardingProgressStore.interruptedActionKey),
        isFalse,
        reason:
            'a record that exists and cannot be parsed is still removed — otherwise the '
            'next read makes the same decision again',
      );
    });

    test('a day-old transaction is not resurrected', () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      final OnboardingProgressStore store = OnboardingProgressStore(vault);
      await store.saveInterruptedAction(
        InterruptedAction(
          route: '/request/new',
          startedAt: DateTime.utc(2026, 8, 20),
        ),
      );
      expect(
        await store.readInterruptedAction(now: DateTime.utc(2026, 8, 27)),
        isNull,
        reason:
            'returning someone to a transaction they started three weeks ago is a '
            'surprise, not a courtesy',
      );
    });

    test('verification is outstanding until screen 10 is reached', () {
      expect(DeferredVerification.isOutstanding(null), isTrue);
      expect(
        DeferredVerification.isOutstanding(OnboardingStep.liveness),
        isTrue,
      );
      expect(
        DeferredVerification.isOutstanding(OnboardingStep.success),
        isFalse,
      );
    });
  });
}
