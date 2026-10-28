import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Checking a notarized document against the registry, from the document screen
/// (`WN-246`).
///
/// **The reference is typed, and that is not a shortcoming.** Web's Verify control opens
/// the public verifier with nothing filled in, because the thing being verified is a
/// document someone is holding — often not the one on screen, and often handed over by a
/// third party. `POST /verify/document` takes the DocOnChain code and nothing else will
/// do; the signed-documents payload carries no code, so there is nothing to prefill and
/// pretending otherwise would mean checking a different document than the user meant.
///
/// The verdict rendering is DEL-1's, deliberately: three outcomes, each with its own glyph
/// and its own sentence, and a transport failure never rendered as "not verified".
class VerifyDocumentScreen extends StatefulWidget {
  const VerifyDocumentScreen({
    super.key,
    required this.onCheck,
    required this.onBack,
    this.onScan,
    this.result,
    this.isChecking = false,
    this.isOffline = false,
    this.onVerifyCommission,
    this.initialReference,
  });

  /// Runs the check. The parent owns the round trip and reports it back through
  /// [isChecking] and [result].
  final ValueChanged<String> onCheck;

  /// Opens the camera and answers with the code read out of the QR, or null when the user
  /// came back without one (`WN-254`).
  ///
  /// **The QR is the intended affordance.** It is printed on the sealed instrument exactly
  /// so nobody has to transcribe a vault code, and this product's user is the one least
  /// able to transcribe one accurately — a check that fails on a misread character says
  /// something alarming about a document that is perfectly good. The typed field below
  /// stays as the SF-14 equivalent, not as the primary path.
  ///
  /// Null where no camera is available, which leaves the typed field standing alone rather
  /// than offering a control that cannot work.
  final Future<String?> Function()? onScan;

  final VoidCallback onBack;

  /// The last answer, or null when none has been given this visit.
  final VerificationResult? result;

  final bool isChecking;
  final bool isOffline;

  /// Leaves for the notary's commission, the seal's *other* check.
  ///
  /// **Both squares are printed on the same page.** The document QR answers whether the
  /// act is on record; the seal's `quanby_url` QR answers whether the person who performed
  /// it is commissioned, which is the question web's `/verify/enp-commission` page exists
  /// for. A user who means to ask the second should not have to find a QR to do it — this
  /// is that path typed, and the one a refused camera leaves standing (SF-14).
  ///
  /// Null leaves the control off entirely rather than drawing one that goes nowhere.
  final VoidCallback? onVerifyCommission;

  /// A reference the screen opens with — a code read from a QR before this screen was on
  /// the stack. The parent runs the check; this only puts the code where the user can see
  /// which one was read, so a wrong square is obvious from the field rather than from the
  /// verdict.
  final String? initialReference;

  @override
  State<VerifyDocumentScreen> createState() => _VerifyDocumentScreenState();
}

class _VerifyDocumentScreenState extends State<VerifyDocumentScreen> {
  late final TextEditingController _reference = TextEditingController(
    text: widget.initialReference ?? '',
  );

  /// The verdict card, for [didUpdateWidget] to bring into view.
  final GlobalKey _verdict = GlobalKey();

  @override
  void dispose() {
    _reference.dispose();
    super.dispose();
  }

  /// **A new verdict is scrolled to** (MQA-3, 10/29). On a 375x667 phone it is drawn
  /// below the fold, so a check answered by Enter changed nothing the user could see.
  /// Scheduled after the frame: the card has no render object until it is built.
  @override
  void didUpdateWidget(VerifyDocumentScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.result == null || identical(widget.result, oldWidget.result)) {
      return;
    }
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      final BuildContext? card = _verdict.currentContext;
      if (card == null || !mounted) return;
      Scrollable.ensureVisible(
        card,
        alignmentPolicy: ScrollPositionAlignmentPolicy.keepVisibleAtEnd,
        duration: AppMotion.standard,
        curve: Curves.easeOut,
      );
    });
  }

  /// Scans, then checks — **without a second tap**.
  ///
  /// A scanner that filled the field and waited would make the QR a slower way to type.
  /// The code also lands in the field rather than only in the request, so what was checked
  /// is visible, correctable, and readable aloud to somebody on the phone.
  Future<void> _scan() async {
    final Future<String?> Function()? scan = widget.onScan;
    if (scan == null) return;
    final String? code = await scan();
    if (!mounted || code == null || code.isEmpty) return;
    setState(() => _reference.text = code);
    widget.onCheck(code);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool hasReference = _reference.text.trim().isNotEmpty;

    // Ordered as the user should be told: what is happening, then what the connection
    // will not allow, then what is missing (SF-08).
    final String? blocked = widget.isChecking
        ? l10n.delChecking
        : widget.isOffline
        ? l10n.delOfflineNotice
        : !hasReference
        ? l10n.verifyReferenceMissing
        : null;

    return Material(
      type: MaterialType.transparency,
      child: SafeArea(
        child: SingleChildScrollView(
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
                    l10n.delVerificationHeading,
                    style: theme.textTheme.headlineMedium,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                // FR-DEL-04's required one-line "what this proves". Its own sentence, not
                // the document card's: there is no code on this screen to call "this code".
                Text(
                  l10n.delVerifyScreenExplainer,
                  style: theme.textTheme.bodyMedium,
                ),
                const SizedBox(height: AppSpacing.md),

                // The document's own affordance, above the fallback rather than beside it.
                if (widget.onScan != null) ...<Widget>[
                  QButton.primary(
                    label: l10n.verifyScanAction,
                    icon: Icons.qr_code_scanner_outlined,
                    onPressed: widget.isChecking ? null : _scan,
                    disabledReason: widget.isChecking ? l10n.delChecking : null,
                    analyticsAction: 'verify_open_scanner',
                  ),
                  const SizedBox(height: AppSpacing.md),
                ],

                // Below the document's own check, because it answers a different
                // question — and above the reference field, because a user who scanned
                // the wrong square is looking here, not at the keyboard.
                if (widget.onVerifyCommission
                    case final VoidCallback open) ...<Widget>[
                  QButton.secondary(
                    key: const Key('verify-open-commission'),
                    label: l10n.verifyCommissionOpenAction,
                    icon: Icons.verified_user_outlined,
                    onPressed: widget.isChecking ? null : open,
                    disabledReason: widget.isChecking ? l10n.delChecking : null,
                    analyticsAction: 'verify_open_commission',
                  ),
                  const SizedBox(height: AppSpacing.md),
                ],

                QTextField(
                  label: l10n.verifyReferenceLabel,
                  helperText: l10n.verifyReferenceHelper,
                  controller: _reference,
                  enabled: !widget.isChecking,
                  disabledReason: widget.isChecking ? l10n.delChecking : null,
                  autocorrect: false,
                  onChanged: (String _) => setState(() {}),
                  onSubmitted: (String value) {
                    if (blocked != null) return;
                    widget.onCheck(value.trim());
                  },
                ),
                const SizedBox(height: AppSpacing.md),
                QButton.secondary(
                  label: l10n.delCheckNow,
                  icon: Icons.verified_outlined,
                  onPressed: blocked != null
                      ? null
                      : () => widget.onCheck(_reference.text.trim()),
                  disabledReason: blocked,
                  isLoading: widget.isChecking,
                  loadingLabel: l10n.delChecking,
                  analyticsAction: 'verify_check_reference',
                ),
                if (widget.result
                    case final VerificationResult outcome?) ...<Widget>[
                  const SizedBox(height: AppSpacing.md),
                  _Verdict(key: _verdict, result: outcome),
                ],
                const SizedBox(height: AppSpacing.xl),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// DEL-1's verdict card. Icon **and** words: the three outcomes must not be told apart by
/// colour alone (SF-07), and this is the screen where mistaking one for another matters
/// most.
class _Verdict extends StatelessWidget {
  const _Verdict({super.key, required this.result});

  final VerificationResult result;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final String title = result.outcome.titleOf(l10n);
    final String body = switch (result.outcome) {
      VerificationOutcome.verified => l10n.delVerifiedBody(
        result.notaryName ?? l10n.delDetailNotary,
        result.executedAt == null
            ? l10n.delDetailDate
            : PhFormats.dateLong(result.executedAt!),
      ),
      VerificationOutcome.notVerified => l10n.delNotVerifiedBody,
      VerificationOutcome.couldNotCheck => l10n.delUncheckedBody,
    };

    return Semantics(
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        semanticLabel: '$title. $body',
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Icon(switch (result.outcome) {
              VerificationOutcome.verified => Icons.verified_outlined,
              VerificationOutcome.notVerified => Icons.report_problem_outlined,
              VerificationOutcome.couldNotCheck => Icons.cloud_off_outlined,
            }, color: theme.colorScheme.onSurfaceVariant),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    title,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(body, style: theme.textTheme.bodyMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
