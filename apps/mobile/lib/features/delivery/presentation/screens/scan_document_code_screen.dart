import 'dart:async';

import 'package:flutter/material.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/document_code_scan.dart';
import 'package:mobile/features/delivery/domain/enp_commission_status.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

/// Reading the QR on a sealed notarized document (`WN-254`).
///
/// **The QR is how a notarized document is meant to be checked.** It is printed on the
/// instrument precisely so nobody has to transcribe a vault code, and this product's user
/// is the one least able to transcribe one accurately — a verification that fails because
/// a character was misread says something alarming about a document that is perfectly
/// good.
///
/// It answers with the **code**, not a verdict: `documentCodeFromScan` unpacks whatever
/// the QR holds, and the caller runs the same `POST /verify/document` a typed reference
/// runs. One route, one verdict, one place that decides what "verified" means.
///
/// **The typed field is an equal path, not a lesser one** (SF-14, SF-30). Aiming a phone
/// at a square is a visual, two-handed act; the control that leaves here for the keyboard
/// is on screen from the start rather than offered after a failure.
class ScanDocumentCodeScreen extends StatefulWidget {
  const ScanDocumentCodeScreen({
    super.key,
    required this.onCode,
    required this.onTypeInstead,
    required this.onBack,
    this.onCommission,
  });

  /// Called once, with the code read out of the QR.
  final ValueChanged<String> onCode;

  /// Called once, when the QR was the seal's commission link rather than a document.
  ///
  /// **A sealed instrument carries both.** `build-doconchain-document-stamp.ts` stamps
  /// `…/verify/enp-commission?commission=…&roll=…` into the seal, so a user aiming at the
  /// page may well hit that square — and it is not a mis-scan, it is the other half of the
  /// same verification. Null leaves such a QR unreadable, which is what callers that have
  /// no commission destination should say.
  final ValueChanged<EnpCommissionRef>? onCommission;

  /// Leaves for the keyboard. The SF-14 equivalent, offered from the start.
  final VoidCallback onTypeInstead;

  final VoidCallback onBack;

  @override
  State<ScanDocumentCodeScreen> createState() => _ScanDocumentCodeScreenState();
}

class _ScanDocumentCodeScreenState extends State<ScanDocumentCodeScreen> {
  final MobileScannerController _controller = MobileScannerController(
    // One format, because one is what is on the document. Narrowing it keeps the detector
    // off barcodes the user did not mean to scan.
    formats: const <BarcodeFormat>[BarcodeFormat.qrCode],
    detectionSpeed: DetectionSpeed.noDuplicates,
  );

  /// Set once a code has been handed over.
  ///
  /// **The camera keeps firing after the first read.** `onDetect` is a stream, not a
  /// question, and without this the same QR reports several times — pushing the verdict
  /// screen once per frame and running the check against a rate-limited route.
  bool _handled = false;

  /// A QR that carried no document code, or a camera that would not open.
  String? _problem;

  @override
  void dispose() {
    unawaited(_controller.dispose());
    super.dispose();
  }

  void _onDetect(BarcodeCapture capture) {
    if (_handled) return;
    for (final Barcode barcode in capture.barcodes) {
      // **The commission link first.** It is a verification URL, so the document reader
      // would otherwise take its last path segment for a vault code — which is how
      // scanning the seal on a genuine document used to produce "not verified".
      final EnpCommissionRef? commission = enpCommissionFromScan(
        barcode.rawValue,
      );
      final ValueChanged<EnpCommissionRef>? onCommission = widget.onCommission;
      if (commission != null && onCommission != null) {
        _handled = true;
        onCommission(commission);
        return;
      }

      final String? code = documentCodeFromScan(barcode.rawValue);
      if (code == null) continue;
      _handled = true;
      widget.onCode(code);
      return;
    }
    // Something was read and it was not a document. Said out loud rather than left to look
    // like a camera that is not working — and **not** phrased as a failed verification,
    // because the document may be perfectly good and the wrong square was scanned.
    final AppL10n l10n = context.l10n;
    if (_problem == null && capture.barcodes.isNotEmpty) {
      setState(() => _problem = l10n.verifyScanUnreadable);
      QSemantics.announce(context, l10n.verifyScanUnreadable);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Material(
      type: MaterialType.transparency,
      child: SafeArea(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: QReadableWidth(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                QBackControl(label: l10n.commonBack, onPressed: widget.onBack),
                const SizedBox(height: AppSpacing.xs),
                Semantics(
                  header: true,
                  child: Text(
                    l10n.verifyScanTitle,
                    style: theme.textTheme.headlineMedium,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  l10n.verifyScanInstruction,
                  style: theme.textTheme.bodyMedium,
                ),
                const SizedBox(height: AppSpacing.md),

                Expanded(
                  child: ClipRRect(
                    borderRadius: AppRadius.mdAll,
                    child: Semantics(
                      // A live camera feed, announced as an image with a purpose rather
                      // than left as an unlabelled surface. The usable path for a
                      // screen-reader user is the control below it.
                      image: true,
                      label: l10n.verifyScanInstruction,
                      child: MobileScanner(
                        controller: _controller,
                        onDetect: _onDetect,
                        // The plugin's own failure surface would be an untranslated
                        // sentence over a black rectangle (FR-GEN-05).
                        errorBuilder:
                            (
                              BuildContext context,
                              MobileScannerException error,
                            ) => Center(
                              child: Padding(
                                padding: AppLayout.pagePadding,
                                child: Text(
                                  l10n.verifyScanNoCamera,
                                  textAlign: TextAlign.center,
                                  style: theme.textTheme.bodyLarge,
                                ),
                              ),
                            ),
                      ),
                    ),
                  ),
                ),

                if (_problem case final String problem?) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      problem,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.error,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ],

                const SizedBox(height: AppSpacing.md),
                QButton.secondary(
                  label: l10n.verifyScanTypeInstead,
                  icon: Icons.keyboard_outlined,
                  onPressed: widget.onTypeInstead,
                  analyticsAction: 'verify_scan_type_instead',
                ),
                const SizedBox(height: AppSpacing.md),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
