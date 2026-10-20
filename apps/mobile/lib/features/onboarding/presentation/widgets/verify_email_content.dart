import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

@immutable
class VerifyEmailContentData {
  const VerifyEmailContentData({
    required this.email,
    required this.codeError,
    required this.isExpired,
    required this.isBusy,
    required this.resendWait,
  });

  final String email;
  final String? codeError;
  final bool isExpired;
  final bool isBusy;
  final Duration resendWait;
}

@immutable
class VerifyEmailActions {
  const VerifyEmailActions({
    required this.onBack,
    required this.onOpenEmailApp,
    required this.onResend,
    required this.onSubmit,
    this.onChangeEmail,
    this.onVerifyLater,
  });

  final VoidCallback onBack;

  /// Null leaves the link off (PAL-111).
  final VoidCallback? onChangeEmail;

  /// "Verify later" — null leaves it off (PAL-111).
  final VoidCallback? onVerifyLater;
  final VoidCallback? onOpenEmailApp;
  final VoidCallback? onResend;
  final VoidCallback onSubmit;

  /// SUP-1's help centre. Null in contexts that have no router beneath them.
}

/// Annex A screen 6 — Verify email.
///
/// **Open Email is the primary action and Continue is subordinate, which inverts what this
/// screen used to do.** The reference is right about the order: a code cannot be typed
/// before it has been read, so the action that gets the user to the code comes first. The
/// code field is still what the screen is *for*, which is why Continue is a real control
/// rather than a link, and why it says so when it cannot be pressed yet.
///
/// **The guidance row above the actions draws no chevron.** The reference puts one there
/// and a button underneath it, which is two controls for one destination; the row explains
/// and the button acts.
///
/// **Not yet built: the reference's envelope illustration.** Its top-right carries a
/// stylised opened envelope. There is no such asset — `assets/illustrations/` has no
/// envelope — so the space is left to the page rather than filled with artwork invented
/// here. One image drops into the hero when the Client supplies it.
class VerifyEmailContent extends StatelessWidget {
  const VerifyEmailContent({
    super.key,
    required this.data,
    required this.actions,
    required this.controller,
    required this.focusNode,
  });

  final VerifyEmailContentData data;
  final VerifyEmailActions actions;
  final TextEditingController controller;
  final FocusNode focusNode;

  /// The third screen of the create-your-account phase. See [QStepDots] on why the header
  /// counts four while the funnel counts ten.
  static const int phaseStep = 3;
  static const int phaseLength = 4;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool canResend = actions.onResend != null;
    final bool isComplete = controller.text.length == VerificationCode.length;

    return Column(
      children: <Widget>[
        Expanded(
          // Inside the safe area, so scrolled content stops below the clock
          // (`NPH-OB-3` AC8).
          child: SafeArea(
            bottom: false,
            child: SingleChildScrollView(
              child: QReadableWidth(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppLayout.pageGutter,
                    AppSpacing.xxs,
                    AppLayout.pageGutter,
                    AppSpacing.md,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      SizedBox(
                        width: double.infinity,
                        child: Wrap(
                          key: const Key('verify-email-header'),
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          runSpacing: AppSpacing.xs,
                          children: <Widget>[
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                QBackControl(
                                  label: l10n.commonBack,
                                  onPressed: actions.onBack,
                                  showLabel: false,
                                ),
                                const SizedBox(width: AppSpacing.xxs),
                                QBrandLockup(
                                  height: AppSizing.brandLockupHeight,
                                  semantics: QImageSemantics.informative(
                                    l10n.appTitle,
                                  ),
                                ),
                              ],
                            ),
                            QStepDots(
                              currentStep: phaseStep,
                              totalSteps: phaseLength,
                              label: l10n.onbAccountPhase(
                                phaseStep,
                                phaseLength,
                              ),
                              semanticLabel: l10n.onbAccountPhaseSpoken(
                                phaseStep,
                                phaseLength,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      // No eyebrow (`NPH-OB-1` AC8): "Verify your account" over "Verify
                      // your email." said the same thing twice.
                      Text(
                        key: const Key('verify-email-title'),
                        l10n.onbVerifyHeadline,
                        style: theme.textTheme.displayLarge,
                      ),
                      const SizedBox(height: AppSpacing.sm),

                      // One node, so the address is not read as a separate fragment from the
                      // sentence that introduces it.
                      // **The address is its own line, not a span inside the sentence.**
                      // The reference emphasises it in place; drawn as a span it stops being
                      // findable as text — by a test, and by anything that reads the tree —
                      // and AC 1 is about the exact address being on the screen.
                      Semantics(
                        container: true,
                        label:
                            '${l10n.onbVerifySentTo} ${data.email}. '
                            '${l10n.onbVerifyCodeInstruction}',
                        excludeSemantics: true,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            Text(
                              l10n.onbVerifySentTo,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                            Text(
                              data.email,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: theme.colorScheme.secondary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: AppSpacing.xxs),
                            Text(
                              l10n.onbVerifyCodeInstruction,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),

                      QOtpField(
                        key: const Key('verify-email-code'),
                        controller: controller,
                        focusNode: focusNode,
                        label: l10n.onbVerifyCodeLabel,
                        length: VerificationCode.length,
                        enabled: !data.isBusy,
                        hasError: data.codeError != null,
                        // **Not autofocused.** The first thing to do on this screen is read
                        // the code, which is in another app; stealing focus raises the
                        // keyboard over the instructions before there is anything to type.
                        autofocus: false,
                        onCompleted: (_) => actions.onSubmit(),
                      ),
                      if (data.codeError != null) ...<Widget>[
                        const SizedBox(height: AppSpacing.xs),
                        _CodeProblem(message: data.codeError!),
                      ],
                      const SizedBox(height: AppSpacing.md),

                      // **Directly under the boxes, where the reference puts it below the
                      // actions.** "I don't have a code" is the question a user has while
                      // looking at the empty boxes, not after scrolling past two buttons —
                      // and at 200% font scale these were the only enabled controls on the
                      // screen, far enough down the page that Flutter dropped them from the
                      // semantics tree altogether.
                      Text(
                        l10n.onbVerifyNotReceived,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      // **A `Wrap`, not a squeezed `Row`.** Two text links side by side fit
                      // at ordinary sizes and not at 200% scale, where `Flexible` shrinks
                      // each to nothing rather than letting them stack — and a control
                      // squeezed to zero width leaves the semantics tree, which is SF-03's
                      // "any control becoming unreachable".
                      LayoutBuilder(
                        builder: (BuildContext context, BoxConstraints box) {
                          final double width = box.maxWidth;
                          return Wrap(
                            key: const Key('verify-email-recovery-actions'),
                            alignment: WrapAlignment.start,
                            // SF-11 measures the *rendered* targets, and a text button's target
                            // reaches past its label — so the gap between them is set from the
                            // rule rather than from what looks right.
                            spacing: AppSizing.minNeighbourSpacing * 2,
                            runSpacing: AppSizing.minNeighbourSpacing,
                            children: <Widget>[
                              // **The label stays put and only the reason counts down.** Passing
                              // the countdown to both printed "Resend email in 28s" twice —
                              // once on the control and once underneath it as its reason.
                              ConstrainedBox(
                                // **Half the row at most** (`NPH-UI-5`). While the resend waits, the button draws
                                // "You can ask for a new code in 42s." under itself and grew as wide as that
                                // sentence, pushing "Change email" onto a line of its own below the fold.
                                constraints: BoxConstraints(
                                  maxWidth:
                                      (width -
                                          AppSizing.minNeighbourSpacing * 2) /
                                      2,
                                ),
                                child: QButton.tertiary(
                                  label: l10n.onbVerifyResend,
                                  onPressed: actions.onResend,
                                  disabledReason: canResend
                                      ? null
                                      : l10n.onbVerifyResendWait(
                                          OneTimeCode.formatCountdown(
                                            data.resendWait,
                                          ),
                                        ),
                                  analyticsAction: 'resend_verification_code',
                                ),
                              ),
                              if (actions.onChangeEmail != null)
                                QButton.tertiary(
                                  label: l10n.onbVerifyChangeEmail,
                                  onPressed: actions.onChangeEmail,
                                  analyticsAction: 'change_email_from_verify',
                                ),
                            ],
                          );
                        },
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        l10n.onbVerifySpamReminder,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      // Room between the "no code?" help and the card below it; they were
                      // flush, so the card read as part of the reminder.
                      const SizedBox(height: AppSpacing.md),

                      if (data.isExpired)
                        _ExpiredCode(onSendNew: actions.onResend)
                      else
                        QJourneyRow(
                          key: const Key('verify-email-last-content'),
                          icon: QIcons.email,
                          title: l10n.onbVerifyOpenAppTitle,
                          detail: l10n.onbVerifyOpenAppDetail,
                        ),
                      const SizedBox(height: AppSpacing.xl),

                      QButton.primary(
                        key: const Key('verify-email-open-action'),
                        label: l10n.onbVerifyOpenEmail,
                        onPressed: actions.onOpenEmailApp,
                        icon: Icons.arrow_forward,
                        iconAlignment: IconAlignment.end,
                        disabledReason: actions.onOpenEmailApp == null
                            ? l10n.onbVerifyInstruction
                            : null,
                        analyticsAction: 'open_email_app',
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      // **Outlined, not the tinted fill the other screens use for a
                      // subordinate action.** This one spends most of its life disabled —
                      // there is no code yet — and SF-08 puts the reason *under* it as text.
                      // On the light-blue tint that sentence measured 4.37:1 against SF-06's
                      // 4.5, so the button gives up the fill rather than the reason.
                      QButton.secondary(
                        key: const Key('verify-email-primary'),
                        label: l10n.onbVerifyContinue,
                        onPressed: data.isBusy || !isComplete
                            ? null
                            : actions.onSubmit,
                        disabledReason: data.isBusy
                            ? l10n.shellLoadingBody
                            : (isComplete
                                  ? null
                                  : l10n.onbVerifyCodeIncomplete),
                        analyticsAction: 'submit_verification_code',
                      ),
                      // PAL-111: the sign-up escape hatch. A tertiary link beneath the
                      // two real actions, so it is findable without competing with them.
                      if (actions.onVerifyLater != null) ...<Widget>[
                        const SizedBox(height: AppSpacing.xs),
                        QButton.tertiary(
                          key: const Key('verify-email-later'),
                          label: l10n.onbVerifyLater,
                          onPressed: actions.onVerifyLater,
                          analyticsAction: 'verify_email_later',
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        const QTrustFooter(),
      ],
    );
  }
}

/// The code's error, under the boxes rather than inside them.
///
/// `QOtpField` colours its boxes when something is wrong; SF-06 and SF-07 require the
/// reason in words and an icon as well, which is what this adds. A live region, because the
/// message appears without the user moving focus.
class _CodeProblem extends StatelessWidget {
  const _CodeProblem({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      liveRegion: true,
      label: message,
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(
            Icons.error_outline,
            size: AppSizing.iconSm,
            color: theme.colorScheme.error,
          ),
          const SizedBox(width: AppSpacing.xs),
          Flexible(
            child: Text(
              message,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ExpiredCode extends StatelessWidget {
  const _ExpiredCode({required this.onSendNew});

  final VoidCallback? onSendNew;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Semantics(
      container: true,
      liveRegion: true,
      explicitChildNodes: true,
      child: QCard(
        key: const Key('verify-email-last-content'),
        tone: QCardTone.tinted,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              l10n.onbVerifyExpiredTitle,
              style: theme.textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.onbVerifyExpiredBody, style: theme.textTheme.bodyMedium),
            const SizedBox(height: AppSpacing.md),
            QButton.secondary(
              label: l10n.onbVerifySendNewCode,
              onPressed: onSendNew,
              disabledReason: onSendNew == null ? l10n.shellLoadingBody : null,
              analyticsAction: 'send_new_code_after_expiry',
            ),
          ],
        ),
      ),
    );
  }
}
