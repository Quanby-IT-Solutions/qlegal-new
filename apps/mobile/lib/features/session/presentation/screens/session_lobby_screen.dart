import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';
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
    this.durationMinutes,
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
    this.gateTitle,
    this.onJoinAudioOnly,
    this.onGetHelp,
    this.isEndedSession = false,
    this.completion,
    this.onGoToDocuments,
    this.primaryActionLabel,
    this.audioOnlyActionLabel,
    this.isEntering = false,
    this.entryAllowed = true,
    this.entryMessage,
    this.consultation,
    this.isHost = false,
    this.onMessage,
    this.deviceCheck = LobbyDeviceCheck.none,
    this.appointmentTitle,
    this.clientName,
    this.enpName,
    this.isGuest = false,
    this.acknowledgment,
    this.acknowledgmentPending = false,
  });

  /// The notarial acknowledgment row, where this booking asks for one.
  final Widget? acknowledgment;

  /// Entry waits until it is ticked.
  final bool acknowledgmentPending;

  /// The booking's subject and parties, drawn as web's summary card. Each is omitted
  /// when the appointment read did not carry it.
  final String? appointmentTitle;
  final String? clientName;
  final String? enpName;

  /// An invited signer, who gets web's invitation sentence.
  final bool isGuest;

  /// What the lobby's own camera and microphone test can show (`WN-280`).
  ///
  /// Defaulted to [LobbyDeviceCheck.none] so a screen built without one — a fixture, a
  /// platform with no camera — draws the questions exactly as it did before rather than
  /// claiming a test that did not run.
  final LobbyDeviceCheck deviceCheck;

  /// What the lobby knows about a consultation, null for a notarisation (CON-11).
  final LobbyConsultation? consultation;

  /// Whether the viewer is the lawyer hosting the session. The default heading says "Your
  /// notary is now available", which is the client's news; the lawyer is the notary.
  final bool isHost;

  /// Opens Messages, offered when a consultation's window has closed (CON-11).
  final VoidCallback? onMessage;

  final String? primaryActionLabel;
  final String? audioOnlyActionLabel;
  final bool isEntering;
  final bool entryAllowed;
  final String? entryMessage;
  final SessionReadiness readiness;

  /// When the ENP scheduled this session, or null when the app does not know (`WN-244`).
  ///
  /// **Nullable because "we have not read it yet" is a real state.** The route used to
  /// pass `DateTime.now()` in that case, so the card announced the session was ready above
  /// today's date and the current clock time — a schedule nobody had set. A line that
  /// cannot be stated is omitted instead.
  final DateTime? scheduledAt;

  /// How long the ENP booked it for, when the appointment states a length (`WN-244`).
  final int? durationMinutes;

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

  /// A heading specific to [gate], where there is one.
  final String? gateTitle;

  /// NFR-OFF-05's fallback, offered only where the provider supports it.
  final VoidCallback? onJoinAudioOnly;

  final VoidCallback? onGetHelp;

  /// Whether the appointment is simply over.
  ///
  /// Replaces [_unavailable]'s generic "we can't let you in" with an honest "this session
  /// has ended" and a way forward — an expected, ordinary outcome should not be described
  /// as though something had gone wrong.
  final bool isEndedSession;

  /// The sealed document's own screen, built by the caller once it knows the act is
  /// complete for this signer.
  ///
  /// **A whole widget, not a set of booleans.** The route already owns the fetch-once
  /// state, so it builds the `CompletionScreen` itself and hands it down. Null while that
  /// is still being found out, which is when the plain ended copy shows instead.
  final Widget? completion;

  /// Sends an unsealed-but-ended appointment back to the Documents tab. Null only when
  /// [isEndedSession] is false, where it is never read.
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
        key: const Key('lobby-root'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              // **Full width, at the page gutter** (MQA-13). The `Wrap` shrank to its
              // two controls and the column centred it, so Back sat wherever the pair
              // happened to start and `spaceBetween` had nothing to spread.
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppLayout.pageGutter,
                ),
                child: SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    // **A floor, not only an arrangement.** `spaceBetween` distributes what
                    // is spare, and a `Wrap` that shrink-wraps its children has none — so
                    // Back and "Check again" rendered flush against each other, 0.0 dp
                    // apart against SF-11's 8. The spacing is set from the rule so the
                    // arrangement cannot take it away.
                    spacing: AppSizing.minNeighbourSpacing,
                    runSpacing: AppSizing.minNeighbourSpacing,
                    children: <Widget>[
                      QBackControl(label: l10n.commonBack, onPressed: onBack),
                      if (isAvailable)
                        QTapTarget(
                          // Re-runs the four device checks; a bare `TextButton` would run
                          // them once per tap.
                          child: QSingleTap(
                            action: onRecheck,
                            builder:
                                (
                                  BuildContext context,
                                  VoidCallback? activate,
                                ) => TextButton.icon(
                                  onPressed: activate,
                                  icon: const Icon(
                                    Icons.refresh,
                                    size: AppSizing.iconSm,
                                  ),
                                  label: Text(l10n.vidCheckAgain),
                                ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              Expanded(
                child: consultation?.isClosed == true
                    ? _consultationClosed(theme, l10n, consultation!)
                    : isAvailable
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
  ({String title, String body}) _refusal(AppL10n l10n) => switch (gate) {
    // The `guest_requires_google` gate used to have its own words here. The backend no
    // longer returns it — `LobbyGate` has no such constant — so the case went with it
    // rather than being kept as an unreachable branch that reads like a live rule.
    //
    // Some gate closed. Which one is not something this screen should guess at in words it
    // made up — but when the server sends its own sentence, that beats the general copy,
    // because it is the only description of this refusal that is certainly accurate
    // (`WN-191`).
    LobbyGate() => (
      title: gateTitle ?? l10n.vidLobbyGateBlockedTitle,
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

  /// The honest ended state: the appointment is over, plainly said, with a way forward
  /// to the document rather than the generic "we can't let you in".
  ///
  /// **Only reached when [completion] is null** — sealed for this user, `build` shows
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

  /// A confirmed consultation whose window ended unstarted (CON-11). The server's advice is
  /// "Reschedule to continue", but per-signer rescheduling is refused for a consultation,
  /// so this says what the client can do in this app instead.
  Widget _consultationClosed(
    ThemeData theme,
    AppL10n l10n,
    LobbyConsultation consultation,
  ) => QFormLayout(
    primaryAction: QButton.primary(
      key: const Key('lobby-consultation-book-new'),
      label: l10n.vidLobbyConsultationBookNew,
      onPressed: onReschedule,
      analyticsAction: 'lobby_consultation_book_new',
    ),
    secondaryAction: onMessage == null
        ? null
        : QButton.secondary(
            key: const Key('lobby-consultation-message'),
            label: l10n.vidLobbyConsultationMessage,
            onPressed: onMessage,
            analyticsAction: 'lobby_consultation_message',
          ),
    children: <Widget>[
      Text(
        l10n.vidLobbyConsultationClosedTitle,
        style: theme.textTheme.headlineMedium,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        l10n.vidLobbyConsultationClosedBody(
          PhFormats.dateTime(consultation.closesAt),
        ),
        style: theme.textTheme.bodyLarge,
      ),
    ],
  );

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
        LobbyPageHeader(isGuest: isGuest),
        const SizedBox(height: AppSpacing.md),
        LobbyCard(
          child: Padding(
            padding: AppLayout.cardPadding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Text(copy.title, style: theme.textTheme.titleLarge),
                const SizedBox(height: AppSpacing.sm),
                Text(copy.body, style: theme.textTheme.bodyMedium),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _lobby(BuildContext context, ThemeData theme, AppL10n l10n) {
    final bool canJoin =
        readiness.canJoin &&
        entryAllowed &&
        !acknowledgmentPending &&
        !isEntering;
    final bool stacksCompactRows =
        MediaQuery.textScalerOf(
          context,
        ).scale(theme.textTheme.bodyMedium?.fontSize ?? AppSpacing.md) >=
        (theme.textTheme.headlineLarge?.fontSize ?? AppSpacing.xxl);

    // PAL-85: at large text the pinned panel took half the screen and pushed the
    // readiness confirmations below it. The way out ("Book a new consultation" or
    // "Reschedule") is not what this screen exists for, so from 150% text it leaves the
    // pinned panel and closes the scrolling content instead; Join stays pinned.
    final bool unpinsSecondary =
        MediaQuery.textScalerOf(context).scale(AppSpacing.md) >=
        AppSpacing.md * 1.5;
    final Widget secondary = QButton.secondary(
      // A consultation cannot be moved; this opens a new request (CON-11).
      label: consultation == null
          ? l10n.vidLobbyReschedule
          : l10n.vidLobbyConsultationBookNew,
      onPressed: onReschedule,
      analyticsAction: 'reschedule_session',
    );

    return QFormLayout(
      primaryAction: DecoratedBox(
        key: const Key('lobby-actions'),
        // QButton's disabled reason is rendered below its tinted disabled fill. Giving
        // the complete action/reason pair an opaque surface keeps that small copy at AA
        // contrast without duplicating the shared control or changing its semantics.
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerLowest,
          border: Border(
            top: BorderSide(color: theme.colorScheme.outlineVariant),
          ),
        ),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xxs),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              QButton.primary(
                // **Entering is a working control, not a disabled one** (`WN-245`).
                //
                // This asserted on tap. `canJoin` is `… && !isEntering`, so `onPressed`
                // went null the moment Join was pressed — while `disabledReason` was
                // suppressed by its own `|| isEntering`. A null handler with no reason is
                // precisely what SF-08's assertion refuses, so the user's tap put a red
                // screen in front of them and the session opened behind it.
                //
                // `WN-184` is the same fault on the quote screen: a handler and a reason
                // computed by two expressions that have to agree. They cannot disagree
                // here either now — the entering state is the one case where the control
                // is neither usable nor refused, and `isLoading` is what that state is
                // called. `vidLobbyEntering` was already the loading sentence; it is read
                // as one rather than pasted over the label of a dead button.
                label: primaryActionLabel ?? l10n.vidLobbyJoin,
                icon: Icons.videocam_outlined,
                // Non-null while entering: `isLoading` makes the control inert, which is
                // what draws the spinner instead of a grey rectangle.
                onPressed: canJoin || isEntering ? onJoin : null,
                isLoading: isEntering,
                loadingLabel: isEntering ? l10n.vidLobbyEntering : null,
                // SF-08 — a disabled control says why. A failed check is named (PAL-17 F2,
                // `993d6282d`); the wiring was lost when this screen was aligned with the
                // mobile branch (`ef69b834b`), so a failed location read "Confirm you can be
                // seen and heard" after both were confirmed (MQA-10, iOS, 11/3).
                disabledReason: canJoin || isEntering
                    ? null
                    : entryMessage ??
                          readiness.joinBlockedReasonOf(l10n) ??
                          (acknowledgmentPending
                              ? 'Confirm the notarial acknowledgment before '
                                    'entering this session.'
                              : l10n.vidReadinessPending),
                analyticsAction: 'join_session',
              ),
              if (entryAllowed && entryMessage != null)
                Text(
                  entryMessage!,
                  style: TextStyle(color: theme.colorScheme.error),
                ),
              if (!unpinsSecondary) ...<Widget>[
                const SizedBox(height: AppSizing.minNeighbourSpacing),
                secondary,
              ],
            ],
          ),
        ),
      ),
      children: <Widget>[
        LobbyPageHeader(isGuest: isGuest),
        const SizedBox(height: AppSpacing.sm),
        _summary(theme, l10n),
        const SizedBox(height: AppSpacing.sm),

        // Web's "Ready to join" card: every check and confirmation is one row of it.
        LobbyCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  AppSpacing.sm,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                child: Semantics(
                  header: true,
                  child: Text(
                    'Ready to join',
                    style: theme.textTheme.titleMedium,
                  ),
                ),
              ),
              // FR-VID-01 — the checks, each with its state in words and a one-line fix.
              for (final ReadinessCheck check in ReadinessCheck.values)
                KeyedSubtree(
                  key: check == ReadinessCheck.microphone
                      ? const Key('lobby-microphone-check')
                      : check == ReadinessCheck.values.last
                      ? const Key('lobby-last-readiness-check')
                      : null,
                  child: SessionLobbyCheckRow(
                    result:
                        readiness.resultFor(check) ??
                        CheckResult.checking(check),
                    onOpenSettings: onOpenSettings,
                    onVerifyIdentity: onVerifyIdentity,
                    isVerifying: isVerifying,
                    stacksContent: stacksCompactRows,
                  ),
                ),
              // FR-VID-02 — confirmed by the user, not inferred. A preview nobody looked
              // at is not a check.
              SessionLobbyConfirmation(
                title: l10n.vidSelfViewTitle,
                confirmLabel: l10n.vidSelfViewConfirm,
                isConfirmed: readiness.hasConfirmedSelfView,
                onConfirm: onConfirmSelfView,
                analyticsAction: 'confirm_self_view',
                // The picture the question is about (`WN-280`). Absent where the camera
                // could not be opened — and the note then says so.
                evidence: deviceCheck.selfView == null
                    ? null
                    : SessionLobbySelfView(
                        view: deviceCheck.selfView!,
                        semanticsLabel: sessionSelfViewLabel(
                          l10n,
                          isHost: isHost,
                          isConsultation: consultation != null,
                        ),
                      ),
                note: deviceCheck.cameraNoteOf(l10n, isHost: isHost),
              ),
              SessionLobbyConfirmation(
                title: l10n.vidAudioTestTitle,
                confirmLabel: l10n.vidAudioTestConfirm,
                isConfirmed: readiness.hasConfirmedAudio,
                onConfirm: onConfirmAudio,
                analyticsAction: 'confirm_audio_test',
                evidence: deviceCheck.isMicrophoneLive
                    ? SessionLobbyLevelMeter(
                        level: deviceCheck.level,
                        isHearing: deviceCheck.hasHeardVoice,
                      )
                    : null,
                note: deviceCheck.audioNoteOf(l10n, isHost: isHost),
              ),
              ?acknowledgment,
              LobbyRow(
                key: const Key('lobby-session-open-row'),
                state: entryAllowed ? CheckState.passed : CheckState.unknown,
                title: entryAllowed ? 'Session open' : 'Session not open yet',
              ),
            ],
          ),
        ),
        // NFR-OFF-05 — the warning and the fallback, together, because a warning without
        // an alternative is just bad news.
        if (readiness.shouldOfferAudioOnly &&
            onJoinAudioOnly != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          QCard(
            tone: QCardTone.tinted,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  l10n.vidPoorConnectionTitle,
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  l10n.vidPoorConnectionBody,
                  style: theme.textTheme.bodyMedium,
                ),
                const SizedBox(height: AppSpacing.sm),
                QButton.secondary(
                  // The same pair, and the same fault (`WN-245`): this one had no reason
                  // at all, so every state that disabled it asserted. Reached less often
                  // — the card is drawn only on a poor connection — and no less fatal.
                  label: audioOnlyActionLabel ?? l10n.vidAudioOnlyJoin,
                  onPressed:
                      (entryAllowed && !acknowledgmentPending) || isEntering
                      ? onJoinAudioOnly
                      : null,
                  isLoading: isEntering,
                  loadingLabel: isEntering ? l10n.vidLobbyEntering : null,
                  disabledReason:
                      (entryAllowed && !acknowledgmentPending) || isEntering
                      ? null
                      : entryMessage ?? l10n.vidReadinessPending,
                  analyticsAction: 'join_audio_only',
                ),
              ],
            ),
          ),
        ],

        if (unpinsSecondary) ...<Widget>[
          const SizedBox(height: AppSpacing.xl),
          secondary,
        ],
      ],
    );
  }

  /// The booking: what it is, when, and who is in it.
  Widget _summary(ThemeData theme, AppL10n l10n) {
    final bool hasParties = clientName != null || enpName != null;
    return LobbyCard(
      key: const Key('lobby-session-summary'),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.sm,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            if (appointmentTitle != null) ...<Widget>[
              const LobbyEyebrow(
                label: 'Title',
                hint: 'Subject of this booking.',
              ),
              Text(appointmentTitle!, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.sm),
            ],
            if (hasParties) ...<Widget>[
              const LobbyEyebrow(
                label: 'Participants',
                hint: 'Parties joining this booking.',
              ),
              const SizedBox(height: AppSpacing.xxs),
              LobbyParticipants(
                tiles: <LobbyParticipantTile>[
                  if (clientName != null)
                    LobbyParticipantTile(role: 'Client', name: clientName!),
                  if (enpName != null)
                    LobbyParticipantTile(
                      role: 'Electronic Notary Public',
                      name: enpName!,
                    ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            Semantics(
              header: true,
              // What a screen reader hears is what the card shows (CON copy sweep): this read
              // "Your notary session is ready!" on a consultation whose card said otherwise.
              label: consultation == null
                  ? isHost
                        ? '${l10n.vidLobbyHostTitle} ${l10n.vidLobbyHostSubtitle}'
                        : '${l10n.vidLobbyTitle} ${l10n.vidLobbySubtitle}'
                  : '${l10n.vidLobbyConsultationTitle} '
                        '${consultation!.headline(l10n)}',
              excludeSemantics: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    consultation == null
                        ? (isHost ? l10n.vidLobbyHostTitle : l10n.vidLobbyTitle)
                        : l10n.vidLobbyConsultationTitle,
                    style: theme.textTheme.titleMedium,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    switch (consultation) {
                      null =>
                        isHost
                            ? l10n.vidLobbyHostSubtitle
                            : l10n.vidLobbySubtitle,
                      final LobbyConsultation c => c.headline(l10n),
                    },
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  // **The ENP's own schedule, or no line at all** (`WN-244`). Annex A-2
                  // screen 6 shows the time because the time is the point: a user is being
                  // asked to join something they booked. Printing the current clock instead
                  // answered the question wrongly rather than leaving it open.
                  if (scheduledAt case final DateTime at) ...<Widget>[
                    Wrap(
                      spacing: AppSpacing.md,
                      runSpacing: AppSpacing.xs,
                      children: <Widget>[
                        SessionLobbyIconLine(
                          icon: QIcons.calendar,
                          text: PhFormats.date(at),
                        ),
                        SessionLobbyIconLine(
                          icon: QIcons.clock,
                          text: PhFormats.time(at),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                  ],
                  Text(
                    // **The length that was actually booked, where there is one.** The
                    // generic sentence is an estimate of a notarisation, and it was shown
                    // over every booking regardless — a 90-minute consultation included,
                    // which is the same defect as the date above (`WN-244`, CON-11).
                    //
                    // A consultation keeps its own sentence (CON-11): it is the product
                    // whose length the client chose and paid for, so it is named as the
                    // booking rather than as this session's duration. A notarisation that
                    // states a length gets the neutral one, and only a booking that states
                    // no length at all falls back to the estimate.
                    switch ((consultation, durationMinutes)) {
                      (LobbyConsultation(minutes: final int minutes), _) =>
                        l10n.vidLobbyConsultationLength(
                          ConsultationDuration.labelOf(l10n, minutes),
                        ),
                      (_, final int minutes) => l10n.vidLobbyBookedFor(
                        ConsultationDuration.labelOf(l10n, minutes),
                      ),
                      _ => l10n.vidLobbyDuration,
                    },
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The consultation facts the lobby draws (CON-11): when the window ends, the booked
/// length, and whether the window has already closed unstarted.
class LobbyConsultation {
  const LobbyConsultation({
    required this.closesAt,
    this.minutes,
    this.isClosed = false,
    this.hasStarted = false,
  });

  final DateTime closesAt;
  final int? minutes;
  final bool isClosed;

  /// The lawyer has opened the room (CON-DEV-17 item 3). The header then says they are
  /// waiting, not that they "can start it any time".
  final bool hasStarted;

  /// The line under the lobby heading.
  String headline(AppL10n l10n) => hasStarted
      ? l10n.vidLobbyConsultationStarted
      : l10n.vidLobbyConsultationOpen(PhFormats.dateTime(closesAt));
}
