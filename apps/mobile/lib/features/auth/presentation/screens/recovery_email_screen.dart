import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/email_validation.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Reset by email — ask, send, confirm (AUTH-3, FR-AU-07, SF-26).
///
/// **Two states in one screen, not two screens.** The user has already chosen a route;
/// pushing another screen to say "we sent it" adds a back stack they have no reason to
/// walk. The sent state replaces the form in place.
class RecoveryEmailScreen extends StatefulWidget {
  const RecoveryEmailScreen({
    super.key,
    required this.onSend,
    required this.onBack,
    required this.onTryAnotherWay,
    this.initialEmail = '',
  });

  /// Requests the link. Never reports whether the address has an account — see
  /// [ResetEmailOutcome].
  final Future<ResetEmailOutcome> Function(String email) onSend;

  final VoidCallback onBack;

  /// Returns to the three routes. **The forward path that makes the sent state safe**
  /// (SF-26): resend alone would strand a user whose address was simply wrong.
  final VoidCallback onTryAnotherWay;

  final String initialEmail;

  @override
  State<RecoveryEmailScreen> createState() => _RecoveryEmailScreenState();
}

class _RecoveryEmailScreenState extends State<RecoveryEmailScreen> {
  late final TextEditingController _email = TextEditingController(
    text: widget.initialEmail,
  );
  bool _busy = false;
  bool _sent = false;
  String? _error;
  String _sentTo = '';

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final String value = EmailValidator.normalise(_email.text);
    final AppL10n l10n = context.l10n;

    // Checked here so a typo is a hint rather than a link quietly sent nowhere — the
    // server accepts any address and answers the same way, so it will never tell us.
    if (EmailValidator.validate(value) != null) {
      setState(() => _error = l10n.recoveryEmailInvalid);
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });
    final ResetEmailOutcome outcome = await widget.onSend(value);
    if (!mounted) return;

    setState(() {
      _busy = false;
      switch (outcome) {
        case ResetEmailOutcome.sent:
          _sent = true;
          _sentTo = value;
        case ResetEmailOutcome.throttled:
          _error = l10n.recoveryErrorThrottled;
        case ResetEmailOutcome.failed:
          _error = l10n.recoveryErrorFailed;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'auth',
      step: _sent ? 'recovery_email_sent' : 'recovery_email',
      index: 2,
      count: 2,
      child: Scaffold(
        // The campaign band is pinned below everything so FND-4's pill floats over
        // artwork rather than over a control. See [QTrustFooter].
        body: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppLayout.pageGutter,
                  AppSpacing.xxs,
                  AppLayout.pageGutter,
                  0,
                ),
                child: Row(
                  key: const Key('recovery-email-header'),
                  children: <Widget>[
                    QBackControl(
                      label: l10n.commonBack,
                      onPressed: widget.onBack,
                      showLabel: false,
                    ),
                    // Centred on the page rather than on what is left of it, so the back
                    // control's width is held again on the far side.
                    Expanded(
                      child: Center(
                        child: QBrandLockup(
                          height: AppSizing.brandLockupHeight,
                          semantics: QImageSemantics.informative(l10n.appTitle),
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSizing.minTouchTarget),
                  ],
                ),
              ),
              Expanded(child: _sent ? _sentBody(l10n) : _formBody(l10n)),
              const QTrustFooter(),
            ],
          ),
        ),
      ),
    );
  }

  Widget _formBody(AppL10n l10n) {
    final ThemeData theme = Theme.of(context);

    // **A scrolling page rather than [QFormLayout]'s pinned action.** The reference sets
    // the security notice and the way back to the other routes *after* Send reset link;
    // pinned, those land above a control that comes after them in the tree and focus then
    // runs bottom-to-top through them (SF-30). The screen fits a phone, so the action is
    // on screen anyway. Same reasoning as the sign-in screen.
    return SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(
        AppLayout.pageGutter,
        AppSpacing.xxs,
        AppLayout.pageGutter,
        AppSpacing.md,
      ),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              l10n.authEyebrow,
              textAlign: TextAlign.center,
              style: theme.textTheme.labelLarge?.copyWith(
                color: theme.colorScheme.primary,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              key: const Key('recovery-email-title'),
              l10n.recoveryEmailPromptTitle,
              style: theme.textTheme.displaySmall,
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.recoveryEmailPromptBody,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.md),

            QTextField(
              label: l10n.recoveryEmailFieldLabel,
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              textCapitalization: TextCapitalization.none,
              autocorrect: false,
              autofillHints: const <String>[AutofillHints.email],
              // No placeholder: the reference uses one *instead of* a label, and this
              // field already carries the label inside the box — "Email address" above
              // "Enter your email address" is the same words twice, and at 310% the
              // second line is the one that truncates.
              leadingIcon: const Icon(Icons.email_outlined),
              errorText: _error,
              enabled: !_busy,
              // Return sends, as it does on Sign in (MQA-13): it did nothing, and the
              // button was the only way to send the link.
              textInputAction: TextInputAction.send,
              onSubmitted: (String _) {
                if (!_busy) _send();
              },
              onChanged: (String _) {
                if (_error != null) setState(() => _error = null);
              },
            ),
            const SizedBox(height: AppSpacing.sm),
            QButton.primary(
              key: const Key('recovery-email-primary'),
              label: l10n.recoveryEmailAction,
              onPressed: _busy ? null : _send,
              isLoading: _busy,
              icon: Icons.arrow_forward,
              iconAlignment: IconAlignment.end,
              fullWidth: true,
              loadingLabel: l10n.recoveryEmailSending,
              disabledReason: _busy ? l10n.recoveryEmailSending : null,
              analyticsAction: 'send_recovery_link',
            ),
            const SizedBox(height: AppSizing.minNeighbourSpacing),

            // **Why the answer is the same whatever you type**, and the consequence of
            // going through with it. The first is the reference's; the second was on this
            // screen already and is still worth saying before the user commits, because
            // finding a tablet signed out afterwards reads as something having gone wrong.
            _SecurityNote(
              key: const Key('recovery-email-last-content'),
              lines: <String>[
                l10n.recoveryPrivacyNotice,
                l10n.recoverySignOutWarning,
              ],
            ),
            const SizedBox(height: AppSizing.minNeighbourSpacing),
            // SF-26: the way out when this address is not the one with the account.
            QJourneyRow(
              icon: QIcons.support,
              title: l10n.recoveryAnotherMethod,
              detail: l10n.recoveryIntro,
              showDivider: true,
              onTap: widget.onTryAnotherWay,
              hint: l10n.recoveryIntro,
            ),
          ],
        ),
      ),
    );
  }

  Widget _sentBody(AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    const EdgeInsets padding = EdgeInsets.fromLTRB(
      AppSpacing.xl,
      AppSpacing.sm,
      AppSpacing.xl,
      AppSpacing.xl,
    );

    // The primary action out of the sent state is **not** resend. A user whose link is
    // simply late would tap it repeatedly and hit the throttle; the one who needs help
    // is the one whose address was wrong, and only the other routes help them.
    final Widget primary = QButton.primary(
      label: l10n.recoverySentOtherWays,
      onPressed: widget.onTryAnotherWay,
      analyticsAction: 'recovery_try_another_way',
    );
    // Same defect the support chat's send button had: nulling `onPressed` leaves the
    // control disabled with no reason given, which `QButton` asserts against (SF-08) —
    // a red screen on the next build, on the screen someone reaches when they are
    // already locked out. `isLoading` disables it *and* says why.
    final Widget secondary = QButton.secondary(
      label: l10n.recoverySentResend,
      isLoading: _busy,
      loadingLabel: l10n.shellLoadingLabel,
      onPressed: () {
        setState(() => _sent = false);
        _send();
      },
      analyticsAction: 'recovery_resend_link',
    );
    final List<Widget> message = <Widget>[
      Text(l10n.recoverySentTitle, style: theme.textTheme.headlineSmall),
      const SizedBox(height: AppSpacing.sm),
      Text(l10n.recoverySentBody(_sentTo), style: theme.textTheme.bodyLarge),
      const SizedBox(height: AppSpacing.lg),
      Text(l10n.recoverySentNotArrived, style: theme.textTheme.titleMedium),
    ];

    // **At large text this screen scrolls as one page** (MQA-13 H, Miguel 2026-11-06).
    // Pinned, the buttons left the message a short window cut mid-line on a 375x667
    // phone at 200%. This screen has no field and so no keyboard, which is the case
    // SF-13's pin exists for; the deviation is this screen only, from 1.5x, and every
    // other QFormLayout screen keeps its pinned action.
    if (MediaQuery.textScalerOf(context).scale(1) >= 1.5) {
      return SafeArea(
        bottom: false,
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          // The help pill's gutter (`WN-097`), which QFormLayout would have reserved.
          padding: padding.copyWith(
            bottom: padding.bottom + MediaQuery.paddingOf(context).bottom,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              ...message,
              const SizedBox(height: AppSpacing.lg),
              primary,
              const SizedBox(height: AppSpacing.sm),
              secondary,
            ],
          ),
        ),
      );
    }

    return QFormLayout(
      padding: padding,
      primaryAction: primary,
      secondaryAction: secondary,
      children: message,
    );
  }
}

/// The tinted note the reference sets beneath the action: a tile, a rule, and body text.
///
/// **Body text, not a heading.** [QJourneyRow] would draw the first line bold, and these
/// are two plain sentences of consequence rather than the name of something you can tap.
class _SecurityNote extends StatelessWidget {
  const _SecurityNote({super.key, required this.lines});

  final List<String> lines;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TextScaler scaler = MediaQuery.textScalerOf(context);
    final bool largeText = scaler.scale(1) >= 1.5;
    return Semantics(
      container: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // From 1.5x the tile and its rule are dropped (MQA-13 E), the same rule as
            // the boxed field: at 200% on a 375-point phone they took about 40% of the
            // card and left the note one or two words a line. Below 1.5x the tile
            // scales with the text, so it does not become a stamp next to four lines.
            if (!largeText) ...<Widget>[
              SizedBox.square(
                dimension: scaler.scale(AppSizing.minTouchTarget),
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: theme.colorScheme.surface,
                    borderRadius: AppRadius.controlAll,
                  ),
                  child: Center(
                    child: QIcon(QIcons.shieldCheck, size: AppSizing.iconMd),
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Container(
                width: AppSizing.borderWidth,
                height: scaler.scale(AppSizing.minTouchTarget),
                color: theme.colorScheme.outlineVariant,
              ),
              const SizedBox(width: AppSpacing.sm),
            ],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  for (final String line in lines) ...<Widget>[
                    if (line != lines.first)
                      const SizedBox(height: AppSpacing.xs),
                    Text(
                      line,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
