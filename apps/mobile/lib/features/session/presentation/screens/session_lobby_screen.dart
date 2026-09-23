import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A-2 screen 6 plus the checks the criteria require (VID-1, FR-VID-01..03,
/// NFR-OFF-05, SEC-10).
///
/// **The annex draws the ready moment; the criteria are mostly about the checks.** Screen 6
/// shows the celebration, the time, and one large "Join session" — which is AC 3, exactly.
/// AC 1, 2, 4 and 5 are the readiness work the sheet does not draw, so it sits above the
/// join action where the user meets it before committing rather than after.
class SessionLobbyScreen extends StatelessWidget {
  const SessionLobbyScreen({
    super.key,
    required this.readiness,
    required this.scheduledAt,
    required this.onJoin,
    required this.onReschedule,
    required this.onRecheck,
    required this.onConfirmSelfView,
    required this.onConfirmAudio,
    required this.onBack,
    this.isAvailable = true,
    this.gate,
    this.onOpenSettings,
    this.onVerifyIdentity,
    this.isVerifying = false,
    this.gateDetail,
    this.onJoinAudioOnly,
    this.onGetHelp,
    this.isEndedSession = false,
    this.completion,
    this.onGoToDocuments,
  });

  final SessionReadiness readiness;
  final DateTime scheduledAt;

  /// FR-VID-03 — the single large unmistakable action.
  final VoidCallback onJoin;

  final VoidCallback onReschedule;
  final VoidCallback onRecheck;
  final VoidCallback onConfirmSelfView;
  final VoidCallback onConfirmAudio;
  final VoidCallback onBack;

  /// Whether the video provider is wired at all (INT-04).
  final bool isAvailable;

  /// Why the server refused, when it was the server that refused.
  ///
  /// **Null means the provider itself is unwired**, which is a different thing and keeps
  /// INT-04's copy. Before this existed every closed gate borrowed that copy, so a user
  /// whose session had simply *ended* was told "joining a session from the app isn't
  /// finished yet" — an untrue statement about the product, delivered instead of the true
  /// one about their appointment.
  final LobbyGate? gate;

  /// SEC-10's recovery route for a previously denied permission.
  final VoidCallback? onOpenSettings;

  /// VID-1 — starts the provider's identity check for this appointment (`WN-191`). Null
  /// where it cannot be offered.
  final VoidCallback? onVerifyIdentity;

  /// True while the provider is being opened, so the control says so rather than looking
  /// like a tap that did nothing.
  final bool isVerifying;

  /// Why the lobby is closed, when something specific is known (`WN-191`, `WN-193`).
  ///
  /// Either the server's own sentence for a refused gate, or the mapped reason a join
  /// failed. Both beat the general copy, and for the same reason: they are the only
  /// descriptions of this particular refusal that are certainly accurate.
  final String? gateDetail;

  /// NFR-OFF-05's fallback, offered only where the provider supports it.
  final VoidCallback? onJoinAudioOnly;

  final VoidCallback? onGetHelp;

  /// Whether the appointment behind this lobby has already ended (`session end` fix).
  ///
  /// **A fact the caller computed, not one this screen infers from [gate].** The server
  /// sends "over" two ways — the dedicated `session_ended` gate, or `wrong_status` with a
  /// `status` of `"ended"` (the path a session that ended from a live call actually
  /// takes, since `lobbyCheck` checks the appointment's own status before it ever reaches
  /// the room's `endedAt` flag) — and only [LobbyDecision.isEnded] holds both readings
  /// together. Passing the plain boolean here keeps this screen from needing to know
  /// [LobbyDecision] at all.
  ///
  /// When true, this replaces [_refusal]'s generic "we can't let you in" with an honest
  /// "this session has ended" and a way forward, rather than describing an expected,
  /// ordinary outcome as if something had gone wrong.
  final bool isEndedSession;

  /// The sealed document's own screen, built by the caller once it knows the act is
  /// complete for this signer (`session end` fix).
  ///
  /// **A whole widget, not a set of booleans.** `SessionLobbyRoute` already owns the
  /// fetch-once state `PAL-20` established for the live session — reading whether the
  /// document exists, fetching it, caching it — so it builds the same `CompletionScreen`
  /// itself and hands it down, the same pattern `NotarialSessionRoute` already uses for
  /// its own signing sheets. Null while that is still being found out, which is when the
  /// plain ended copy shows instead.
  final Widget? completion;

  /// Sends an unsealed-but-ended appointment back to the Documents tab (`session end`
  /// fix). Null only when [isEndedSession] is false, where it is never read.
  final VoidCallback? onGoToDocuments;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'session',
      step: 'lobby',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpacing.sm),
                  child: QBackControl(
                    label: l10n.commonBack,
                    onPressed: onBack,
                  ),
                ),
              ),
              Expanded(
                child: isAvailable
                    ? _lobby(context, theme, l10n)
                    : isEndedSession
                    ? (completion ?? _ended(theme, l10n))
                    : _unavailable(theme, l10n),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// What to say about a refusal, which depends on who refused.
  ///
  /// Three cases rather than ten. The gates the server can return are more numerous than
  /// this, and giving each its own words is a Copy Deck job rather than one to invent here
  /// (`WN-090`) — but a **wrong** explanation is worse than a general one, so the general
  /// case says only what is certainly true and offers a person.
  ///
  /// **Only reached when [isEndedSession] is false.** `build()` branches on that flag
  /// before this ever runs, so `LobbyGate.ended` and a `wrong_status` reading `"ended"`
  /// never fall through to the general "we can't let you in" copy below — an appointment
  /// that simply ended is not a refusal (`session end` fix).
  ({String title, String body}) _refusal(AppL10n l10n) => switch (gate) {
    // Some gate closed. Which one is not something this screen should guess at in words it
    // made up — but when the server sends its own sentence, that beats the general copy,
    // because it is the only description of this refusal that is certainly accurate
    // (`WN-191`).
    LobbyGate() => (
      title: l10n.vidLobbyGateBlockedTitle,
      body: gateDetail ?? l10n.vidLobbyGateBlockedBody,
    ),
    // No gate refused: the join itself did not go through. **The reason belongs here**
    // (`WN-193`). This branch used to say the feature was not built yet, so a backend that
    // was merely down told the user video sessions did not exist — and the catch that
    // produced it discarded the error entirely, which is `WN-110` again.
    null => (
      title: l10n.vidLobbyUnavailableTitle,
      body: gateDetail ?? l10n.vidLobbyUnavailableBody,
    ),
  };

  Widget _unavailable(ThemeData theme, AppL10n l10n) {
    final ({String title, String body}) copy = _refusal(l10n);
    return QFormLayout(
      primaryAction: QButton.primary(
        label: l10n.docListGetHelp,
        onPressed: onGetHelp,
        analyticsAction: 'lobby_unavailable_help',
      ),
      secondaryAction: QButton.secondary(
        label: l10n.vidLobbyReschedule,
        onPressed: onReschedule,
        analyticsAction: 'lobby_unavailable_reschedule',
      ),
      children: <Widget>[
        Text(copy.title, style: theme.textTheme.headlineMedium),
        const SizedBox(height: AppSpacing.sm),
        Text(copy.body, style: theme.textTheme.bodyLarge),
      ],
    );
  }

  /// The honest ended state (`session end` fix): the appointment is over, plainly said,
  /// with a way forward to the document rather than the generic "we can't let you in".
  ///
  /// **Only reached when [completion] is null** — sealed for this user, `build()` shows
  /// that instead. This is "not sealed yet, or still finding out", and either way
  /// Documents is where the answer lands.
  Widget _ended(ThemeData theme, AppL10n l10n) => QFormLayout(
    primaryAction: QButton.primary(
      label: l10n.vidLobbyGoToDocuments,
      onPressed: onGoToDocuments,
      analyticsAction: 'lobby_ended_go_to_documents',
    ),
    children: <Widget>[
      Text(l10n.vidLobbyEndedTitle, style: theme.textTheme.headlineMedium),
      const SizedBox(height: AppSpacing.sm),
      Text(l10n.vidLobbyEndedBody, style: theme.textTheme.bodyLarge),
    ],
  );

  Widget _lobby(BuildContext context, ThemeData theme, AppL10n l10n) {
    final bool canJoin = readiness.canJoin;

    return QFormLayout(
      primaryAction: QButton.primary(
        label: l10n.vidLobbyJoin,
        icon: Icons.videocam_outlined,
        onPressed: canJoin ? onJoin : null,
        // SF-08 — a disabled control says why, and **why** is whichever of the four
        // conditions is actually holding it shut. One sentence for all four told a user
        // with a denied camera to confirm what they had already confirmed (PAL-17 F2).
        disabledReason: readiness.joinBlockedReasonOf(l10n),
        analyticsAction: 'join_session',
      ),
      secondaryAction: QButton.secondary(
        label: l10n.vidLobbyReschedule,
        onPressed: onReschedule,
        analyticsAction: 'reschedule_session',
      ),
      children: <Widget>[
        const Center(
          child: QMascotSlot(
            pose: QeePose.celebration,
            height: 140,
            semantics: QImageSemantics.decorative(),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Semantics(
          header: true,
          label: '${l10n.vidLobbyTitle} ${l10n.vidLobbySubtitle}',
          excludeSemantics: true,
          child: Column(
            children: <Widget>[
              Text(
                l10n.vidLobbyTitle,
                textAlign: TextAlign.center,
                style: theme.textTheme.headlineMedium,
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                l10n.vidLobbySubtitle,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyLarge?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),

        // The time, as Annex A-2 draws it — Manila, 12-hour (NFR-LOC-02).
        QCard(
          tone: QCardTone.tinted,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              _IconLine(
                icon: Icons.calendar_today_outlined,
                text: PhFormats.date(scheduledAt),
              ),
              const SizedBox(height: AppSpacing.xs),
              _IconLine(
                icon: Icons.schedule_outlined,
                text: PhFormats.time(scheduledAt),
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.vidLobbyDuration, style: theme.textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.xl),

        // FR-VID-01 — the checks, each with its state in words and a one-line fix.
        Text(l10n.vidLobbyChecksTitle, style: theme.textTheme.titleLarge),
        const SizedBox(height: AppSpacing.sm),
        for (final ReadinessCheck check in ReadinessCheck.values)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xs),
            child: _CheckRow(
              result: readiness.resultFor(check) ?? CheckResult.checking(check),
              onOpenSettings: onOpenSettings,
              onVerifyIdentity: onVerifyIdentity,
              isVerifying: isVerifying,
            ),
          ),
        const SizedBox(height: AppSpacing.xs),
        Align(
          alignment: Alignment.centerLeft,
          child: QTapTarget(
            child: TextButton.icon(
              onPressed: onRecheck,
              icon: const Icon(Icons.refresh, size: AppSizing.iconSm),
              label: Text(l10n.vidCheckAgain),
            ),
          ),
        ),

        // NFR-OFF-05 — the warning and the fallback, together, because a warning without
        // an alternative is just bad news.
        if (readiness.audioOnlyReason case final AudioOnlyReason reason
            when onJoinAudioOnly != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          QCard(
            tone: QCardTone.tinted,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(reason.titleOf(l10n), style: theme.textTheme.titleMedium),
                const SizedBox(height: AppSpacing.xs),
                Text(reason.bodyOf(l10n), style: theme.textTheme.bodyMedium),
                const SizedBox(height: AppSpacing.sm),
                QButton.secondary(
                  label: l10n.vidAudioOnlyJoin,
                  // SF-08 — the same rule the primary Join now follows (F2): a way out
                  // that is offered and then refused has to say which check refused it.
                  onPressed: readiness.canJoinAudioOnly
                      ? onJoinAudioOnly
                      : null,
                  disabledReason: readiness.audioOnlyBlockedReasonOf(l10n),
                  analyticsAction: 'join_audio_only',
                ),
              ],
            ),
          ),
        ],

        const SizedBox(height: AppSpacing.xl),
        // FR-VID-02 — confirmed by the user, not inferred. A preview nobody looked at is
        // not a check, and the first anyone should learn of a dead microphone is here.
        _Confirmation(
          title: l10n.vidSelfViewTitle,
          confirmLabel: l10n.vidSelfViewConfirm,
          isConfirmed: readiness.hasConfirmedSelfView,
          onConfirm: onConfirmSelfView,
          analyticsAction: 'confirm_self_view',
        ),
        const SizedBox(height: AppSpacing.sm),
        _Confirmation(
          title: l10n.vidAudioTestTitle,
          confirmLabel: l10n.vidAudioTestConfirm,
          isConfirmed: readiness.hasConfirmedAudio,
          onConfirm: onConfirmAudio,
          analyticsAction: 'confirm_audio_test',
        ),
      ],
    );
  }
}

class _IconLine extends StatelessWidget {
  const _IconLine({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    children: <Widget>[
      Icon(icon, size: AppSizing.iconSm),
      const SizedBox(width: AppSpacing.xs),
      Expanded(
        child: Text(text, style: Theme.of(context).textTheme.titleMedium),
      ),
    ],
  );
}

/// One check: name, state in words, and — when it needs one — the fix (FR-VID-01).
class _CheckRow extends StatelessWidget {
  const _CheckRow({
    required this.result,
    required this.onOpenSettings,
    required this.onVerifyIdentity,
    required this.isVerifying,
  });

  final CheckResult result;
  final VoidCallback? onOpenSettings;

  /// Runs the provider's identity check (`WN-191`).
  final VoidCallback? onVerifyIdentity;
  final bool isVerifying;

  static IconData iconFor(CheckState state) => switch (state) {
    CheckState.checking => Icons.more_horiz,
    CheckState.passed => Icons.check_circle_outline,
    CheckState.failed => Icons.error_outline,
    CheckState.unknown => Icons.help_outline,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String name = result.check.labelOf(l10n);
    final String state = result.stateLabelOf(l10n);
    final String? fix = result.fixOf(l10n);

    return QCard(
      // One node: what was checked, how it went, and what to do. Three fragments read
      // separately is how a screen-reader user loses which check they are on.
      semanticLabel: <String>[name, state, ?fix].join('. '),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              // Icon **and** words — never a green dot alone (SF-07).
              Icon(iconFor(result.state)),
              const SizedBox(width: AppSpacing.sm),
              Expanded(child: Text(name, style: theme.textTheme.titleMedium)),
              const SizedBox(width: AppSpacing.xs),
              // Flexible, not a bare Text: the state word is the longest thing on this
              // row in several languages, and an unbounded one pushes the name off the
              // right edge rather than wrapping. WIR-16's fifth check — the longest label
              // paired with the longest state — is what found it.
              Flexible(
                child: Text(
                  state,
                  style: theme.textTheme.bodyMedium,
                  textAlign: TextAlign.end,
                ),
              ),
            ],
          ),
          if (fix != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(fix, style: theme.textTheme.bodyMedium),
          ],
          // SEC-10 — one tap to the OS settings page, for a permission the user
          // previously denied. Offered only where that is actually the cause.
          if (result.needsSettings && onOpenSettings != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                child: TextButton.icon(
                  onPressed: onOpenSettings,
                  icon: const Icon(
                    Icons.settings_outlined,
                    size: AppSizing.iconSm,
                  ),
                  label: Text(l10n.vidOpenSettings),
                ),
              ),
            ),
          ],
          // `WN-191` — the identity check, which recovers through the provider rather than
          // through OS settings. Without this the row states a blocker and offers no way
          // out of it, which is the shape of a wall.
          if (result.needsVerification && onVerifyIdentity != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                child: TextButton.icon(
                  onPressed: isVerifying ? null : onVerifyIdentity,
                  icon: const Icon(
                    Icons.badge_outlined,
                    size: AppSizing.iconSm,
                  ),
                  label: Text(
                    isVerifying
                        ? l10n.vidLivenessOpening
                        : l10n.vidLivenessVerify,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// A confirmation the user gives, rather than one the app infers (FR-VID-02).
class _Confirmation extends StatelessWidget {
  const _Confirmation({
    required this.title,
    required this.confirmLabel,
    required this.isConfirmed,
    required this.onConfirm,
    required this.analyticsAction,
  });

  final String title;
  final String confirmLabel;
  final bool isConfirmed;
  final VoidCallback onConfirm;
  final String analyticsAction;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(title, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.sm),
          if (isConfirmed)
            Row(
              children: <Widget>[
                const Icon(Icons.check_circle_outline),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(confirmLabel, style: theme.textTheme.bodyMedium),
                ),
              ],
            )
          else
            QButton.secondary(
              label: confirmLabel,
              onPressed: onConfirm,
              analyticsAction: analyticsAction,
            ),
        ],
      ),
    );
  }
}
