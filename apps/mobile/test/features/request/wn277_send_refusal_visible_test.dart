import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// `WN-277` — Send request failed and the screen said nothing.
///
/// **The refusal was plumbed and invisible.** `WN-266` routed the mapped failure to
/// `RequestReviewStep`, which draws it as a `QGuidanceSlot` inside the scrolling column,
/// beneath the summary and the fee card. Send is pinned to the bottom of `QFormLayout`, so
/// on a handset the panel renders below the fold: the spinner stopped, nothing within sight
/// changed, and the only available reading was that the button was dead. Reported as
/// exactly that, against a staging log holding
/// `POST /document-review-requests -> 403 :: Complete identity verification on your
/// Profile before booking an appointment.`
///
/// The second half of that report is the `403` itself. This route's gate reads
/// `currentProfileProvider`, which is `keepAlive` with the session as its only reactive
/// input — so the profile fetched at sign-in is what decides whether the wizard opens, and
/// it had gone stale against a server that re-checks identity on every submit.
void main() {
  /// A verified client, which is what the route's gate requires to show the wizard at all.
  const UserProfile verified = UserProfile(
    id: 'u1',
    name: 'Maria Santos',
    email: 'maria@example.ph',
    identityStatus: IdentityStatus.verified,
  );

  const UserProfile unverified = UserProfile(
    id: 'u1',
    name: 'Maria Santos',
    email: 'maria@example.ph',
  );

  /// Complete enough that `isReadyForReview` holds and Send is pressable.
  const RequestDraft ready = RequestDraft(
    purpose: AppointmentPurpose.notarization,
    documentId: 'f1',
    documentTitle: 'Affidavit of Loss',
    bookingDocumentIds: <String>['f1'],
    mode: SessionMode.remote,
    clientRecordingRequested: false,
  );

  /// Refuses [submit] with [failure] and nothing else; every other call inherits
  /// [UnavailableRequestClient]'s refusal, so a test that reaches one fails loudly.
  late QFailure refusal;

  /// What `/profile/me` answers, read fresh on every build so an invalidation can change
  /// it — which is the behaviour under test, not a convenience.
  late List<UserProfile> profileAnswers;

  ProviderContainer containerWith() {
    final InMemorySecureStore vault = InMemorySecureStore();
    vault.values[DraftStore.keyFor(RequestDraftController.draftId)] =
        jsonEncode(ready.toDraftValues());

    return ProviderContainer(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(vault),
        requestClientProvider.overrideWithValue(_RefusingClient(() => refusal)),
        // The gate's input, overridden rather than driven through `profileClient` — the
        // real provider watches the session, and signing in is not what this is about.
        currentProfileProvider.overrideWith((Ref ref) async {
          return profileAnswers.length == 1
              ? profileAnswers.first
              : profileAnswers.removeAt(0);
        }),
        // NPR-1's cap read. It is awaited inside `submit()` before the request is sent, so
        // a submission cannot be reached without it answering.
        uploadLimitStatusProvider.overrideWith(
          (Ref ref) async => const UploadLimitStatus.unknown(),
        ),
      ],
    );
  }

  Future<ProviderContainer> pumpReview(WidgetTester tester) async {
    final ProviderContainer container = containerWith();
    addTearDown(container.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const RequestWizardRoute(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    container.read(requestStepControllerProvider.notifier).goTo(
      RequestStep.review,
    );
    await tester.pumpAndSettle();
    return container;
  }

  setUp(() {
    refusal = FailureMapper.of(FailureKind.forbidden);
    profileAnswers = <UserProfile>[verified];
  });

  group('WN-277 — a refused send is visible without scrolling', () {
    testWidgets('the snackbar carries the catalogue copy and the reference', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      // Stays verified, so the refusal is the only thing that changes on screen.
      profileAnswers = <UserProfile>[verified, verified];

      await pumpReview(tester);

      final Finder send = find.byKey(const Key('request-review-action'));
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('request-submit-refused')),
        findsOneWidget,
        reason:
            'the guidance panel renders below the fold; this is what the user sees',
      );
      expect(
        find.descendant(
          of: find.byKey(const Key('request-submit-refused')),
          matching: find.text(
            '${l10n.shellErrorForbiddenBody}\n'
            '${l10n.shellSupportCode('QL31')}',
          ),
        ),
        findsOneWidget,
        reason:
            'a contactSupport recovery offers no forward path, so the reference '
            'is the only actionable thing in the message',
      );
    });

    testWidgets('a retryable refusal says so without a support reference', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      refusal = FailureMapper.of(FailureKind.timeout);
      profileAnswers = <UserProfile>[verified, verified];

      await pumpReview(tester);

      final Finder send = find.byKey(const Key('request-review-action'));
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      // Scoped to the snackbar: the guidance panel carries the same body, and an
      // unscoped finder would pass on the panel alone — which is the bug.
      final Finder said = find.byKey(const Key('request-submit-refused'));
      expect(
        find.descendant(
          of: said,
          matching: find.text(l10n.shellErrorTimeoutBody),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: said,
          matching: find.textContaining(l10n.shellSupportCode('QL11')),
        ),
        findsNothing,
        reason: 'the way out is the retry button, not a phone call',
      );
    });

    testWidgets('the panel is still drawn, for whoever scrolls back to it', (
      WidgetTester tester,
    ) async {
      profileAnswers = <UserProfile>[verified, verified];

      await pumpReview(tester);

      final Finder send = find.byKey(const Key('request-review-action'));
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('request-review-failure')),
        findsOneWidget,
        reason:
            'the snackbar is the notice; the panel is the copy that stays put',
      );
    });
  });

  group('WN-277 — a forbidden send re-asks the server who the user is', () {
    testWidgets('the stale gate is replaced by the verification screen', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      // The cached answer the wizard opened on, then the truth behind the 403.
      profileAnswers = <UserProfile>[verified, unverified];

      await pumpReview(tester);

      expect(
        find.byKey(const Key('request-review-action')),
        findsOneWidget,
        reason: 'the cached profile said verified, so the wizard opened',
      );

      final Finder send = find.byKey(const Key('request-review-action'));
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(
        find.text(l10n.verifyNeededTitle),
        findsOneWidget,
        reason:
            'the refetch answered unverified, so the route gate names the real '
            'remedy instead of leaving the user on a review screen that cannot '
            'be sent',
      );
      expect(find.text(l10n.verifyNeededAction), findsOneWidget);
    });

    testWidgets('a timeout leaves the wizard where it is', (
      WidgetTester tester,
    ) async {
      refusal = FailureMapper.of(FailureKind.timeout);
      // Would read unverified if anything asked, and nothing should: a timeout says
      // nothing about identity, and refetching on every failure would march a verified
      // user back through onboarding because their connection dropped.
      profileAnswers = <UserProfile>[verified, unverified];

      await pumpReview(tester);

      final Finder send = find.byKey(const Key('request-review-action'));
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('request-review-action')), findsOneWidget);
    });
  });
}

class _RefusingClient extends UnavailableRequestClient {
  _RefusingClient(this._failure);

  final QFailure Function() _failure;

  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async => throw _failure();
}
