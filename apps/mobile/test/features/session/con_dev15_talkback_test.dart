import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// `CON-DEV-15` — what TalkBack found on the consultation device pass (CON-21 step 7,
/// 2026-10-09, Android emulator, release build on staging).
///
/// Each group is one finding, asserted on what a screen reader receives
/// (`getSemanticsData()` on nodes not merged into a parent), not on widget properties.
void main() {
  Widget room({
    required bool isConsultation,
    Widget? selfView,
    bool isHost = false,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: SessionLiveView(
        state: const NotarialSessionState(),
        notaryName: 'Atty. Maria Reyes',
        onToggle: (SessionControl _) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        hasCamera: true,
        hasMicrophone: true,
        canShareScreen: false,
        isShowingScreenShare: false,
        unreadMessages: 0,
        signingStatusIsError: false,
        isConsultation: isConsultation,
        isHost: isHost,
        selfView: selfView,
      ),
    ),
  );

  /// Stands in for the camera surface, which is what reached TalkBack as a tappable
  /// node with no name.
  Widget tappableSurface() => GestureDetector(
    onTap: () {},
    child: const ColoredBox(color: Colors.black),
  );

  /// Every node a screen reader would land on: not merged into a parent.
  List<SemanticsData> readable(WidgetTester tester) {
    final List<SemanticsData> out = <SemanticsData>[];
    void walk(SemanticsNode node) {
      if (!node.isMergedIntoParent) out.add(node.getSemanticsData());
      node.visitChildren((SemanticsNode child) {
        walk(child);
        return true;
      });
    }

    walk(
      tester
          .binding
          .renderViews
          .first
          .owner!
          .semanticsOwner!
          .rootSemanticsNode!,
    );
    return out;
  }

  Future<void> onAPhone(WidgetTester tester, Widget widget) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(widget);
    await tester.pump();
  }

  group('CONDEV15-T01 — the room names the self-view the way the lobby does', () {
    for (final bool consultation in <bool>[true, false]) {
      testWidgets(
        consultation
            ? 'consultation: "how your lawyer will see you"'
            : 'notarisation: "how your notary will see you"',
        (WidgetTester tester) async {
          final SemanticsHandle handle = tester.ensureSemantics();
          await onAPhone(
            tester,
            room(isConsultation: consultation, selfView: tappableSurface()),
          );
          final AppL10n l10n = AppL10n.of(
            tester.element(find.byType(SessionLiveView)),
          );
          final String expected = consultation
              ? l10n.vidSelfViewLabelConsultation
              : l10n.vidSelfViewLabel;

          expect(find.bySemanticsLabel(expected), findsOneWidget);
          // The failure as TalkBack heard it: something to tap with nothing to say.
          final Iterable<SemanticsData> unnamedTargets = readable(tester).where(
            (SemanticsData d) =>
                d.hasAction(SemanticsAction.tap) &&
                d.label.trim().isEmpty &&
                d.value.trim().isEmpty,
          );
          expect(unnamedTargets, isEmpty);
          handle.dispose();
        },
      );
    }
  });

  // MQA-10 walk 10/29: the notary's lobby (and room) told the notary "this is how your
  // notary will see you".
  group('MQA10-L01 — the host is told who sees them', () {
    test('one rule for the lobby and the room', () {
      final AppL10n l10n = lookupAppL10n(AppLocale.english);
      for (final bool consultation in <bool>[true, false]) {
        expect(
          sessionSelfViewLabel(
            l10n,
            isHost: true,
            isConsultation: consultation,
          ),
          l10n.vidSelfViewLabelHost,
        );
      }
      expect(
        sessionSelfViewLabel(l10n, isHost: false, isConsultation: false),
        l10n.vidSelfViewLabel,
      );
      expect(
        sessionSelfViewLabel(l10n, isHost: false, isConsultation: true),
        l10n.vidSelfViewLabelConsultation,
      );
    });

    testWidgets('the notary\'s room says "how your client will see you"', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await onAPhone(
        tester,
        room(isConsultation: false, isHost: true, selfView: tappableSurface()),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(SessionLiveView)),
      );
      expect(find.bySemanticsLabel(l10n.vidSelfViewLabelHost), findsOneWidget);
      expect(find.bySemanticsLabel(l10n.vidSelfViewLabel), findsNothing);
      handle.dispose();
    });
  });

  group('CONDEV15-T02 — an outcome is said when it happens', () {
    Widget app(Widget home, {ProviderContainer? container}) {
      final Widget material = MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: home,
      );
      return container == null
          ? material
          : UncontrolledProviderScope(container: container, child: material);
    }

    testWidgets('Send: "Request sent" is announced, not left for focus to find', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      const RequestDraft ready = RequestDraft(
        // WN-277's ready draft: complete enough that Send is pressable. What is
        // announced comes from the purpose the server recorded (`SubmittedRequest`),
        // which the fake client answers as a consultation.
        purpose: AppointmentPurpose.notarization,
        documents: <RequestDocument>[
          RequestDocument(
            // FLOW-5: a notarization document says why.
            purpose: 'Bank requirement',
            fileObjectIds: <String>['f1'],
            title: 'Affidavit of Loss',
          ),
        ],
        mode: SessionMode.remote,
        clientRecordingRequested: false,
      );
      final InMemorySecureStore vault = InMemorySecureStore();
      vault.values[DraftStore.keyFor(RequestDraftController.draftId)] =
          jsonEncode(ready.toDraftValues());
      final ProviderContainer container = ProviderContainer(
        overrides: [
          draftSecureStorageProvider.overrideWithValue(vault),
          requestClientProvider.overrideWithValue(_AcceptingClient()),
          currentProfileProvider.overrideWith(
            (Ref ref) async => const UserProfile(
              id: 'u1',
              name: 'Maria Santos',
              email: 'maria@example.ph',
              identityStatus: IdentityStatus.verified,
              // FLOW-1: the wizard asks for a number first when the profile has none.
              phone: '+639171234567',
            ),
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        app(const RequestWizardRoute(), container: container),
      );
      await tester.pumpAndSettle();
      container
          .read(requestStepControllerProvider.notifier)
          .goTo(RequestStep.review);
      await tester.pumpAndSettle();
      tester.takeAnnouncements();

      final Finder send = find.byKey(const Key('request-review-action'));
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(
        tester.takeAnnouncements().map(
          (CapturedAccessibilityAnnouncement a) => a.message,
        ),
        contains(
          '${l10n.reqSentTitle}. ${l10n.reqSentSubtitleConsultation.replaceAll(RegExp(r'\.$'), '')}',
        ),
      );
    });

    testWidgets(
      'Pay and accept: "Accepted..." is announced once, on the change',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        // 9:24 AM in Manila. A UTC instant: a local one moved with the runner's zone.
        final DateTime at = DateTime.utc(2026, 10, 9, 1, 24);
        final BookingQuote quote = BookingQuote(
          appointmentId: 'a1',
          isPaymentRequired: true,
          totalFeePhp: 115,
          isPaid: false,
          purpose: AppointmentPurpose.consultation,
          durationMinutes: 30,
          scheduledAt: at,
        );
        Widget screen({required bool accepted}) => app(
          BookingQuoteScreen(
            quote: quote,
            isAccepted: accepted,
            onAccept: (DateTime? _) {},
            onCancel: () {},
            onBack: () {},
          ),
        );

        await tester.pumpWidget(screen(accepted: false));
        await tester.pumpAndSettle();
        tester.takeAnnouncements();

        await tester.pumpWidget(screen(accepted: true));
        await tester.pumpAndSettle();
        final List<String> said = tester
            .takeAnnouncements()
            .map((CapturedAccessibilityAnnouncement a) => a.message)
            .toList();
        expect(said, hasLength(1));
        expect(said.single, startsWith('Accepted.'));
        expect(said.single, contains('9:24'));

        // A rebuild that is not the change says nothing more.
        await tester.pumpWidget(screen(accepted: true));
        await tester.pumpAndSettle();
        expect(tester.takeAnnouncements(), isEmpty);
        expect(l10n.reqQuoteAcceptedConsultationNoTime, isNotEmpty);
      },
    );
  });

  group('CONDEV15-T03 — the wizard says where you are and what a figure is', () {
    Future<void> pumpReview(WidgetTester tester, RequestDraft draft) async {
      final InMemorySecureStore vault = InMemorySecureStore();
      vault.values[DraftStore.keyFor(RequestDraftController.draftId)] =
          jsonEncode(draft.toDraftValues());
      final ProviderContainer container = ProviderContainer(
        overrides: [
          draftSecureStorageProvider.overrideWithValue(vault),
          requestClientProvider.overrideWithValue(_AcceptingClient()),
          currentProfileProvider.overrideWith(
            (Ref ref) async => const UserProfile(
              id: 'u1',
              name: 'Maria Santos',
              email: 'maria@example.ph',
              identityStatus: IdentityStatus.verified,
              // FLOW-1: the wizard asks for a number first when the profile has none.
              phone: '+639171234567',
            ),
          ),
        ],
      );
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
      container
          .read(requestStepControllerProvider.notifier)
          .goTo(RequestStep.review);
      await tester.pumpAndSettle();
    }

    testWidgets('the step counter speaks its position, not only its name', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpReview(
        tester,
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
          documents: <RequestDocument>[
            RequestDocument(
              // FLOW-5: a notarization document says why.
              purpose: 'Bank requirement',
              fileObjectIds: <String>['f1'],
              title: 'Affidavit of Loss',
            ),
          ],
          mode: SessionMode.remote,
          clientRecordingRequested: false,
        ),
      );
      expect(
        find.bySemanticsLabel(
          RegExp(
            '^Step ${RequestStep.review.positionIn(AppointmentPurpose.notarization)} '
            'of ${RequestStep.totalFor(AppointmentPurpose.notarization)}, .+',
          ),
        ),
        findsOneWidget,
      );
      handle.dispose();
    });

    testWidgets("the review card reads the lawyer's fee with its amount", (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpReview(
        tester,
        const RequestDraft(
          purpose: AppointmentPurpose.consultation,
          mode: SessionMode.remote,
          consultationDurationMinutes: 30,
          clientRecordingRequested: false,
        ),
      );
      final Finder card = find.byKey(
        const Key('request-review-consultation-fee'),
      );
      await tester.ensureVisible(card);
      await tester.pumpAndSettle();
      expect(
        find.descendant(
          of: card,
          matching: find.bySemanticsLabel(RegExp("Lawyer's fee\\s+₱50\\.00")),
        ),
        findsOneWidget,
      );
      handle.dispose();
    });
  });
}

/// Takes every send; every other call inherits [UnavailableRequestClient]'s refusal.
class _AcceptingClient extends UnavailableRequestClient {
  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async =>
      const SubmittedRequest(
        id: 'af7aaafe',
        purpose: AppointmentPurpose.consultation,
      );
}
