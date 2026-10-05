import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_route.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// NPR-2's purpose step was unreachable, so a first notarisation could never be sent.
///
/// **A guard written by a screen the wizard never opened.** `RequestStepController` has
/// answered `RequestStep.document` since REQ-1, when `document` *was* the first step.
/// NPR-2 inserted `purpose` ahead of it and made `isComplete(RequestStep.purpose)` insist
/// on a non-null `purpose`, but left the opening step alone — so the wizard opened on step
/// 2 of 4, the one screen that writes `purpose` was never shown, and the field stayed null.
///
/// Everything downstream reads [RequestDraft.effectivePurpose], which answers the
/// contract's `notarization` default, so the review screen showed a complete notarisation:
/// a document, a mode, a fee. Only `isReadyForReview` read the raw field, so Send request
/// was disabled with a reason naming a step the user had never seen — and the review
/// summary draws an Edit link to it only for a *consultation*, so there was no way to it
/// either. It reproduced on a first request and never again: once any draft passes through
/// the purpose step, the answer persists in the vault.
///
/// The same shape as this flow's two previous dead-ends — `bookingDocumentIds` before
/// `WN-170` and `clientRecordingRequested` before `WN-266`: read by a guard, written by
/// nothing. Fixed in the controller, not the domain. The enum's own comment says purpose is
/// "first, and its own step" because it decides whether the document step may be skipped
/// and which modes the mode step may offer, so it cannot be asked later.
void main() {
  const UserProfile verified = UserProfile(
    id: 'u1',
    name: 'Maria Santos',
    email: 'maria@example.ph',
    identityStatus: IdentityStatus.verified,
  );

  /// What a first-time client holds on reaching the wizard: a document uploaded by DOC-1
  /// and no other answer. `purpose` is null because nothing has asked yet.
  const RequestDraft uploadedOnly = RequestDraft(
    documentId: 'f1',
    documentTitle: 'Affidavit of Loss',
    bookingDocumentIds: <String>['f1'],
  );

  Future<ProviderContainer> pumpWizard(
    WidgetTester tester, {
    RequestDraft? seeded,
  }) async {
    final InMemorySecureStore vault = InMemorySecureStore();
    if (seeded != null) {
      vault.values[DraftStore.keyFor(RequestDraftController.draftId)] =
          jsonEncode(seeded.toDraftValues());
    }

    final ProviderContainer container = ProviderContainer(
      overrides: [
        draftSecureStorageProvider.overrideWithValue(vault),
        currentProfileProvider.overrideWith((Ref ref) async => verified),
        uploadLimitStatusProvider.overrideWith(
          (Ref ref) async => const UploadLimitStatus.unknown(),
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
    return container;
  }

  Future<void> tapAction(WidgetTester tester, Key key) async {
    final Finder action = find.byKey(key);
    await tester.ensureVisible(action);
    await tester.pumpAndSettle();
    await tester.tap(action);
    await tester.pumpAndSettle();
  }

  group('NPR-2 — the purpose step is where the wizard opens', () {
    testWidgets('a first request is asked what it is for', (
      WidgetTester tester,
    ) async {
      await pumpWizard(tester);

      expect(
        find.byKey(const Key('request-purpose-option-notarization')),
        findsOneWidget,
        reason:
            'opening on the document step skips the only screen that writes purpose',
      );
    });

    testWidgets('and answering it leaves Send request pressable', (
      WidgetTester tester,
    ) async {
      final ProviderContainer container = await pumpWizard(
        tester,
        seeded: uploadedOnly,
      );

      // Step 1 — what is being booked. The answer this whole bug was about.
      await tapAction(tester, const Key('request-purpose-option-notarization'));
      await tapAction(tester, const Key('request-purpose-continue'));

      // Step 2 — the document, already uploaded, so this step only continues.
      await tapAction(tester, const Key('request-document-action-region'));

      // Step 3 — the mode. Continuing records the recording decline (`WN-266`).
      await tapAction(tester, const Key('request-mode-option-remote'));
      await tapAction(tester, const Key('request-mode-continue'));

      final QButton send = tester.widget<QButton>(
        find.byKey(const Key('request-review-action')),
      );
      expect(
        send.onPressed,
        isNotNull,
        reason:
            'every step the wizard shows has been answered, so Send must be pressable',
      );

      // **The upload survives being asked what it is for.** `withPurpose` rebuilds the
      // draft field by field rather than copying it, and answering step 1 is now on the
      // path of every request — so a field dropped there would empty `documents` and the
      // create contract would refuse the notarisation. A pressable Send cannot catch it:
      // the document step's completion reads `documentId`, which is a different field.
      expect(
        container
            .read(requestDraftControllerProvider)
            .value
            ?.bookingDocumentIds,
        <String>['f1'],
      );
    });
  });
}
