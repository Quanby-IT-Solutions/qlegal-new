import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/enp_commission_status.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Checking the commission of the notary who sealed a document.
///
/// **The seal carries two QRs' worth of meaning and the app only read one.** The document
/// QR answers "is this act real"; the seal's `quanby_url` — built by
/// `build-doconchain-document-stamp.ts` as
/// `…/verify/enp-commission?commission=<no>&roll=<no>` — answers "is the person who
/// performed it commissioned". Web has answered the second since its commission page
/// shipped. Scanning it with this app used to read the literal path segment
/// `enp-commission`, send it to `POST /verify/document` as a vault code, and tell the
/// holder of a genuine instrument that it could not be verified.
///
/// **The typed pair is an equal path, not a fallback** (SF-14, SF-30), for the same reason
/// the document screen's reference field is: aiming a phone at a square is a visual,
/// two-handed act, and a user whose camera is refused is still entitled to the answer.
///
/// **A failure to reach the registry is never drawn as a negative verdict.** The outcome
/// enum keeps the three apart and this screen renders all three differently — the one thing
/// that must not happen is a client concluding a notary is uncommissioned because a request
/// timed out.
class VerifyCommissionScreen extends StatefulWidget {
  const VerifyCommissionScreen({
    super.key,
    required this.onCheck,
    required this.onBack,
    this.initial,
    this.isChecking = false,
    this.status,
    this.wasScanned = false,
  });

  /// Runs the registry lookup for the pair the user has in hand.
  final ValueChanged<EnpCommissionRef> onCheck;

  final VoidCallback onBack;

  /// The pair a scan supplied, prefilled into the fields.
  ///
  /// Web auto-checks when both arrive in the URL; the route does the same, so a scan
  /// lands on an answer rather than on a form the user must submit by hand.
  final EnpCommissionRef? initial;

  final bool isChecking;

  /// The registry's answer, or null before one has been asked for.
  final EnpCommissionStatus? status;

  /// Whether [initial] came from the camera, so the screen can say where the numbers
  /// came from rather than appearing to have invented them.
  final bool wasScanned;

  @override
  State<VerifyCommissionScreen> createState() => _VerifyCommissionScreenState();
}

class _VerifyCommissionScreenState extends State<VerifyCommissionScreen> {
  late final TextEditingController _commission = TextEditingController(
    text: widget.initial?.commissionNo ?? '',
  );
  late final TextEditingController _roll = TextEditingController(
    text: widget.initial?.rollNo ?? '',
  );

  @override
  void dispose() {
    _commission.dispose();
    _roll.dispose();
    super.dispose();
  }

  EnpCommissionRef? get _ref {
    final String commission = _commission.text.trim();
    final String roll = _roll.text.trim();
    if (commission.isEmpty || roll.isEmpty) return null;
    return EnpCommissionRef(commissionNo: commission, rollNo: roll);
  }

  void _submit() {
    final EnpCommissionRef? ref = _ref;
    if (ref == null || widget.isChecking) return;
    widget.onCheck(ref);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    // Ordered as the user should be told: what is happening first, then what is missing
    // (SF-08).
    final String? blocked = widget.isChecking
        ? l10n.verifyCommissionChecking
        : _ref == null
        ? l10n.verifyCommissionNeedBoth
        : null;

    return QAnalyticsStep(
      flow: 'verify',
      step: 'commission',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding.copyWith(
              // This page owns its scrolling and no `Scaffold` resizes for the keyboard,
              // so the room it takes is added to the scroll extent instead.
              bottom: AppSpacing.xxl + MediaQuery.viewInsetsOf(context).bottom,
            ),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.verifyCommissionHeading,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.verifyCommissionExplainer,
                    style: theme.textTheme.bodyMedium,
                  ),

                  if (widget.wasScanned) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    QGuidanceSlot(
                      key: const Key('verify-commission-scanned-notice'),
                      message: l10n.verifyCommissionScannedNotice,
                      tone: QCardTone.tinted,
                    ),
                  ],

                  const SizedBox(height: AppSpacing.md),
                  QTextField(
                    key: const Key('verify-commission-number'),
                    label: l10n.verifyCommissionNumberLabel,
                    helperText: l10n.verifyCommissionNumberHelper,
                    controller: _commission,
                    enabled: !widget.isChecking,
                    disabledReason: widget.isChecking
                        ? l10n.verifyCommissionChecking
                        : null,
                    autocorrect: false,
                    onChanged: (String _) => setState(() {}),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  QTextField(
                    key: const Key('verify-commission-roll'),
                    label: l10n.verifyCommissionRollLabel,
                    helperText: l10n.verifyCommissionRollHelper,
                    controller: _roll,
                    enabled: !widget.isChecking,
                    disabledReason: widget.isChecking
                        ? l10n.verifyCommissionChecking
                        : null,
                    autocorrect: false,
                    onSubmitted: (String _) => _submit(),
                    onChanged: (String _) => setState(() {}),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QButton.primary(
                    key: const Key('verify-commission-action'),
                    label: l10n.verifyCommissionCheckAction,
                    icon: Icons.verified_outlined,
                    isLoading: widget.isChecking,
                    loadingLabel: l10n.verifyCommissionChecking,
                    onPressed: blocked == null ? _submit : null,
                    disabledReason: blocked,
                    analyticsAction: 'verify_commission_check',
                  ),

                  if (widget.status
                      case final EnpCommissionStatus status) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    _Verdict(status: status),
                  ],
                  const SizedBox(height: AppSpacing.md),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// What the registry said, drawn so the three outcomes cannot be mistaken for each other.
class _Verdict extends StatelessWidget {
  const _Verdict({required this.status});

  final EnpCommissionStatus status;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final String title = switch (status.outcome) {
      EnpCommissionOutcome.found =>
        status.headline ?? l10n.verifyCommissionFoundTitle,
      EnpCommissionOutcome.notFound => l10n.verifyCommissionNotFoundTitle,
      EnpCommissionOutcome.couldNotCheck => l10n.verifyCommissionUncheckedTitle,
    };
    final String? body = switch (status.outcome) {
      EnpCommissionOutcome.found => status.message,
      // The server's own sentence when it sent one — it is entitled to explain its answer
      // — and web's wording with the advice that follows when it did not.
      EnpCommissionOutcome.notFound =>
        status.message ?? l10n.verifyCommissionNotFoundBody,
      EnpCommissionOutcome.couldNotCheck => l10n.verifyCommissionUncheckedBody,
    };

    return QCard(
      key: const Key('verify-commission-verdict'),
      tone: QCardTone.tinted,
      child: Semantics(
        container: true,
        liveRegion: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(title, style: theme.textTheme.titleMedium),
            if (body != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xxs),
              Text(
                body,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],

            // **The standing, never inferred.** Shown only when the registry named one:
            // a commission on record with no status is a gap in the answer, and a badge
            // guessed from its absence would be the app's opinion dressed as the Court's.
            if (status.recordStatus
                case final EnpCommissionRecordStatus s) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: QStatusBadge(
                  label: s.labelOf(l10n),
                  tone: switch (s) {
                    EnpCommissionRecordStatus.active => QStatusTone.success,
                    EnpCommissionRecordStatus.expired => QStatusTone.warning,
                    EnpCommissionRecordStatus.suspended => QStatusTone.error,
                  },
                ),
              ),
            ],

            if (status.isFound) ...<Widget>[
              _Row(
                label: l10n.verifyCommissionNameLabel,
                value: status.enpName,
              ),
              _Row(
                label: l10n.verifyCommissionNumberLabel,
                value: status.commissionNo,
              ),
              _Row(label: l10n.verifyCommissionRollLabel, value: status.rollNo),
              _Row(
                label: l10n.verifyCommissionValidUntilLabel,
                value: status.commissionValidUntil,
              ),
              _Row(
                label: l10n.verifyCommissionScStatusLabel,
                value: status.scCommissionStatus,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// One labelled fact, or nothing at all when the registry did not send it.
class _Row extends StatelessWidget {
  const _Row({required this.label, required this.value});

  final String label;
  final String? value;

  @override
  Widget build(BuildContext context) {
    final String? shown = value?.trim();
    if (shown == null || shown.isEmpty) return const SizedBox.shrink();

    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Expanded(
            child: Text(
              label,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(
              shown,
              textAlign: TextAlign.end,
              style: theme.textTheme.bodyMedium,
            ),
          ),
        ],
      ),
    );
  }
}
