import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_screen.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/features/session/presentation/widgets/enb_book_signing_sheet.dart';
import 'package:mobile/features/session/presentation/widgets/ready_to_sign_section.dart';
import 'package:mobile/features/session/presentation/widgets/signing_attestation_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Every control on the signing screens runs **once per press**.
///
/// This screen records a signature against a notarial act. A second press is not a
/// cosmetic defect here: `confirmSigned` tells the server this signer signed, `signBook`
/// writes the notarial book entry, and the signer is standing next to the notary waiting
/// for a page that takes a visible moment — which is exactly when a press gets repeated.
///
/// Presses land inside one frame, which is what a double-tap does on a busy frame.
///
/// **These test the widgets, and cannot test the wiring.** Each one supplies its own
/// action that answers a `Future`, which is what `QSingleTap` needs — so they pass whether
/// or not the route supplies one, and five of this screen's callbacks shipped wrapped in
/// `unawaited` while tests like these were green. The wiring is asserted against the
/// source in `test/core/a11y/button_tap_guard_wiring_test.dart`.
void main() {
  ({QAction action, int Function() calls, void Function() release}) spied() {
    final Completer<void> gate = Completer<void>();
    int calls = 0;
    return (
      action: () async {
        calls++;
        await gate.future;
      },
      calls: () => calls,
      release: () {
        if (!gate.isCompleted) gate.complete();
      },
    );
  }

  Future<void> spam(WidgetTester tester, Finder control) async {
    await tester.ensureVisible(control);
    await tester.pump();
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.tap(control, warnIfMissed: false);
    await tester.pump();
  }

  /// The screen in its confirming phase, which is where the two signature controls live.
  Future<void> pumpConfirming(
    WidgetTester tester, {
    required bool askSigned,
    QAction? onConfirmSigned,
    QAction? onCheckSigned,
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await pumpComponentRaw(
      tester,
      IenSignScreen(
        state: IenSignState(
          phase: IenSignPhase.confirming,
          documentFileId: 'file-1',
          askSigned: askSigned,
        ),
        onBack: () {},
        onReload: () {},
        onTickStatement: (bool _) {},
        onStartLiveness: () {},
        onCheckLocation: () {},
        onContinue: () {},
        onSigningReturn: (String _) {},
        onSigningOutcome: (SigningOutcome _) {},
        onSigningClosed: () {},
        onCheckSigned: onCheckSigned ?? () {},
        onConfirmSigned: onConfirmSigned ?? () {},
        onNotSigned: () {},
        onBookRetry: () {},
        onBookSign: (String _, QSignature? _) {},
        onBookSheetOpen: () {},
        onBookSheetClose: () {},
        onOpenSealed: () {},
        onCopyPassword: () async {},
      ),
    );
  }

  testWidgets('"Yes, I signed" records the signature once', (
    WidgetTester tester,
  ) async {
    final spy = spied();
    await pumpConfirming(tester, askSigned: true, onConfirmSigned: spy.action);

    await spam(tester, find.byKey(const Key('ien-sign-confirm-signed')));
    expect(
      spy.calls(),
      1,
      reason: 'each press tells the server this signer signed',
    );
    spy.release();
    await tester.pump();
  });

  testWidgets('"Check again" asks the server once', (
    WidgetTester tester,
  ) async {
    final spy = spied();
    await pumpConfirming(tester, askSigned: false, onCheckSigned: spy.action);

    await spam(tester, find.byKey(const Key('ien-sign-check-signed')));
    expect(spy.calls(), 1, reason: 'each press is another roster read');
    spy.release();
    await tester.pump();
  });

  testWidgets('the attestation sheet acknowledges once', (
    WidgetTester tester,
  ) async {
    final spy = spied();
    await tester.binding.setSurfaceSize(const Size(402, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await pumpComponentRaw(
      tester,
      SigningAttestationSheet(
        attestation: const SignerAttestation(
          required_: true,
          role: 'principal',
          text: 'I will sign this document of my own free will.',
          acknowledged: false,
        ),
        onConfirm: spy.action,
        onClose: () {},
      ),
    );

    // The box has to be ticked before the control is enabled.
    await tester.tap(find.byType(Checkbox));
    await tester.pump();

    await spam(tester, find.text('I acknowledge this'));
    expect(
      spy.calls(),
      1,
      reason: 'the acknowledgment is written against the act',
    );
    spy.release();
    await tester.pump();
  });

  testWidgets('the Ready-to-sign row opens one signing screen', (
    WidgetTester tester,
  ) async {
    int calls = 0;
    final Completer<void> gate = Completer<void>();
    await tester.binding.setSurfaceSize(const Size(402, 1200));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await pumpComponentRaw(
      tester,
      ReadyToSignSection(
        items: const <PendingIenSigning>[
          PendingIenSigning(
            appointmentId: 'a-1',
            documentFileId: 'file-1',
            documentTitle: 'Deed of Sale',
            enpName: 'Atty. Maria Reyes',
            role: PendingSignerRole.principal,
            signingLinksSent: true,
            canSignNow: true,
          ),
        ],
        onSign: (PendingIenSigning _) async {
          calls++;
          await gate.future;
        },
      ),
    );

    await spam(tester, find.byType(QButton).first);
    expect(calls, 1, reason: 'three taps would push three signing screens');
    gate.complete();
    await tester.pump();
  });

  testWidgets('the notarial book sheet writes one entry', (
    WidgetTester tester,
  ) async {
    int calls = 0;
    final Completer<void> gate = Completer<void>();
    await tester.binding.setSurfaceSize(const Size(402, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await pumpComponentRaw(
      tester,
      EnbBookSigningSheet(
        status: const EnbSigningStatus(
          phase: EnbPhase.notStarted,
          // True, so the signature comes from the provider and the pad is not drawn:
          // the control is enabled without a signature having to be captured first.
          usesProviderSignature: true,
          myPending: <EnbSignatureRequest>[
            EnbSignatureRequest(
              id: 'req-1',
              signerRole: 'principal',
              signerName: 'Ana Cruz',
              entryNumber: '101',
              documentTitle: 'Deed of Sale',
            ),
          ],
        ),
        onSign: (String _, QSignature? _) async {
          calls++;
          await gate.future;
        },
        onClose: () {},
      ),
    );

    // The acknowledgement has to be ticked before the control is enabled.
    await tester.tap(find.byType(Checkbox));
    await tester.pump();

    await spam(tester, find.byType(QButton).last);
    expect(
      calls,
      1,
      reason: 'each press writes an entry into the notarial register',
    );
    gate.complete();
    await tester.pump();
  });
}
