import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The web lobby's card: white, 1px ring, no inner padding of its own.
class LobbyCard extends StatelessWidget {
  const LobbyCard({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    position: DecorationPosition.foreground,
    decoration: BoxDecoration(
      border: Border.all(color: Theme.of(context).colorScheme.outlineVariant),
      borderRadius: AppRadius.cardAll,
    ),
    child: QCard(padding: EdgeInsets.zero, child: child),
  );
}

/// "Session lobby" and the one sentence under it, as web's header.
class LobbyPageHeader extends StatelessWidget {
  const LobbyPageHeader({super.key, this.isGuest = false});

  final bool isGuest;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text('Session lobby', style: theme.textTheme.titleLarge),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          isGuest
              ? 'You were invited to join a live notarization. Complete the '
                    'checks below, then enter the meeting.'
              : 'Confirm each step below before opening the encrypted meeting '
                    'room.',
          style: theme.textTheme.bodySmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}

/// A small capitals heading over a group in the booking card ("PARTICIPANTS").
class LobbyEyebrow extends StatelessWidget {
  const LobbyEyebrow({super.key, required this.label, this.hint});

  final String label;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TextStyle? style = theme.textTheme.labelSmall?.copyWith(
      color: theme.colorScheme.onSurfaceVariant,
    );
    return Wrap(
      spacing: AppSpacing.xs,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: <Widget>[
        Text(label.toUpperCase(), style: style),
        if (hint != null)
          Text(
            hint!,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
      ],
    );
  }
}

/// One party to the booking: web's muted tile with a role over a name.
class LobbyParticipantTile extends StatelessWidget {
  const LobbyParticipantTile({
    super.key,
    required this.role,
    required this.name,
  });

  final String role;
  final String name;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainer,
        borderRadius: AppRadius.controlAll,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.xs,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              role.toUpperCase(),
              style: theme.textTheme.labelSmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(name, style: theme.textTheme.titleSmall),
          ],
        ),
      ),
    );
  }
}

/// Web's two-column participants grid. One column from 150% text, where two would split
/// words.
class LobbyParticipants extends StatelessWidget {
  const LobbyParticipants({super.key, required this.tiles});

  final List<LobbyParticipantTile> tiles;

  @override
  Widget build(BuildContext context) {
    final bool stacks =
        MediaQuery.textScalerOf(context).scale(AppSpacing.md) >=
        AppSpacing.md * 1.5;
    if (stacks || tiles.length < 2) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpacing.xs,
        children: tiles,
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: AppSpacing.xs,
      children: <Widget>[
        for (final LobbyParticipantTile tile in tiles) Expanded(child: tile),
      ],
    );
  }
}

/// The 24dp mark that leads a checklist row (web's `LobbyCheckRowIcon`). Each state has
/// its own shape, so it survives a greyscale render (SF-07). Nothing animates.
class LobbyStateMark extends StatelessWidget {
  const LobbyStateMark({super.key, required this.state});

  final CheckState state;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;
    final (Color colour, IconData icon) = switch (state) {
      CheckState.passed => (semantic.success, Icons.check_circle),
      CheckState.failed => (theme.colorScheme.error, Icons.error),
      CheckState.checking => (
        theme.colorScheme.primary,
        Icons.pending_outlined,
      ),
      CheckState.unknown => (semantic.warning, Icons.radio_button_unchecked),
    };
    return ExcludeSemantics(
      child: Icon(icon, size: AppSizing.iconMd, color: colour),
    );
  }
}

/// A row of the "Ready to join" card: hairline above, mark, then title and content.
class LobbyRow extends StatelessWidget {
  const LobbyRow({
    super.key,
    required this.state,
    required this.title,
    this.status,
    this.trailing,
    this.children = const <Widget>[],
  });

  final CheckState state;
  final String title;
  final Widget? status;
  final Widget? trailing;

  /// Lined up under the title, as web insets them.
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(
          top: BorderSide(color: theme.colorScheme.outlineVariant),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.xs,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            LobbyStateMark(state: state),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(title, style: theme.textTheme.titleSmall),
                  ?status,
                  ...children,
                ],
              ),
            ),
            if (trailing != null) ...<Widget>[
              const SizedBox(width: AppSpacing.xs),
              trailing!,
            ],
          ],
        ),
      ),
    );
  }
}

class SessionLobbyIconLine extends StatelessWidget {
  const SessionLobbyIconLine({
    super.key,
    required this.icon,
    required this.text,
  });

  final String icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: <Widget>[
      QIcon(icon, size: AppSizing.iconSm),
      const SizedBox(width: AppSpacing.xs),
      Flexible(
        child: Text(text, style: Theme.of(context).textTheme.titleSmall),
      ),
    ],
  );
}

/// One readiness result with its state in words and an actionable recovery.
class SessionLobbyCheckRow extends StatelessWidget {
  const SessionLobbyCheckRow({
    super.key,
    required this.result,
    required this.onOpenSettings,
    required this.onVerifyIdentity,
    required this.isVerifying,
    required this.stacksContent,
  });

  final CheckResult result;
  final VoidCallback? onOpenSettings;
  final VoidCallback? onVerifyIdentity;
  final bool isVerifying;
  final bool stacksContent;

  /// The icon for a row: what is being checked, never how it went. The badge beside it
  /// carries the state, so a status glyph here either repeats it or contradicts it.
  static String _iconFor(ReadinessCheck check) => switch (check) {
    ReadinessCheck.camera => QIcons.camera,
    ReadinessCheck.microphone => QIcons.microphone,
    ReadinessCheck.connection => QIcons.trackStatus,
    ReadinessCheck.battery => QIcons.battery,
    ReadinessCheck.location => QIcons.notary,
    ReadinessCheck.liveness => QIcons.liveness,
  };

  static Color _colourFor(BuildContext context, CheckState state) =>
      switch (state) {
        CheckState.checking => Theme.of(context).colorScheme.primary,
        CheckState.passed => context.semanticColors.success,
        CheckState.failed => Theme.of(context).colorScheme.error,
        CheckState.unknown => context.semanticColors.warning,
      };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String name = result.check.labelOf(l10n);
    final String state = result.stateLabelOf(l10n);
    final String? fix = result.fixOf(l10n);

    return Semantics(
      label: QSemantics.spoken(<String>[name, state, ?fix]),
      excludeSemantics: true,
      child: LobbyRow(
        state: result.state,
        title: name,
        status: Text(
          state,
          style: theme.textTheme.bodySmall?.copyWith(
            color: _colourFor(context, result.state),
            fontWeight: FontWeight.w600,
          ),
        ),
        // At large text the words need the width more than the picture does.
        trailing: stacksContent
            ? null
            : QIcon(_iconFor(result.check), size: AppSizing.iconSm),
        children: <Widget>[
          if (stacksContent)
            QIcon(_iconFor(result.check), size: AppSizing.iconSm),
          if (fix != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            Text(fix, style: theme.textTheme.bodySmall),
          ],
          if (result.needsSettings && onOpenSettings != null)
            QTapTarget(
              child: TextButton.icon(
                onPressed: onOpenSettings,
                icon: const Icon(
                  Icons.settings_outlined,
                  size: AppSizing.iconSm,
                ),
                label: Text(l10n.vidOpenSettings),
              ),
            ),
          if (result.needsVerification && onVerifyIdentity != null)
            QTapTarget(
              child: TextButton.icon(
                onPressed: isVerifying ? null : onVerifyIdentity,
                icon: const Icon(Icons.badge_outlined, size: AppSizing.iconSm),
                label: Text(
                  isVerifying
                      ? l10n.vidLivenessOpening
                      : l10n.vidLivenessVerify,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// What the lobby's own device test can show, in terms this screen can draw (`WN-280`).
///
/// **Presentation-shaped on purpose.** The test itself lives behind `LobbyPreview` and
/// holds a vendor's video track; this carries the already-built picture and three facts,
/// so neither this file nor the screen imports an SDK to ask whether a bar should light.
class LobbyDeviceCheck {
  const LobbyDeviceCheck({
    this.selfView,
    this.isStarting = false,
    this.hasRun = false,
    this.isMicrophoneLive = false,
    this.level = 0,
    this.hasHeardVoice = false,
  });

  /// Nothing tested, nothing claimed — the state every fixture and every platform
  /// without a camera gets.
  static const LobbyDeviceCheck none = LobbyDeviceCheck();

  /// The live camera, already built. Null when there is none to draw.
  final Widget? selfView;

  /// The devices are being opened.
  final bool isStarting;

  /// The test has been attempted and has finished — what tells "not yet" apart from
  /// "could not", which are different sentences to put under a question.
  final bool hasRun;

  final bool isMicrophoneLive;

  /// The loudest band of the current input, 0..1.
  final double level;

  final bool hasHeardVoice;

  /// The line under the self-view, or null when the picture speaks for itself.
  ///
  /// [isHost]: the viewer is the notary or lawyer, who is told about their client rather
  /// than about "your notary" (MQA-10, iOS 11/3).
  String? cameraNoteOf(AppL10n l10n, {bool isHost = false}) {
    if (isStarting && selfView == null) return l10n.vidSelfViewStarting;
    if (selfView == null && hasRun) {
      return isHost
          ? l10n.vidSelfViewUnavailableHost
          : l10n.vidSelfViewUnavailable;
    }
    return null;
  }

  /// The line under the meter. [isHost] as for [cameraNoteOf].
  String? audioNoteOf(AppL10n l10n, {bool isHost = false}) {
    if (isMicrophoneLive) {
      return hasHeardVoice ? l10n.vidAudioTestHeard : l10n.vidAudioTestSpeak;
    }
    if (isStarting) return null;
    if (!hasRun) return null;
    return isHost
        ? l10n.vidAudioTestUnavailableHost
        : l10n.vidAudioTestUnavailable;
  }
}

/// A readiness confirmation explicitly supplied by the user.
///
/// **It now has something to confirm** (`WN-280`). The question and the button were the
/// whole check: "Can you see yourself?" over a card with no picture in it, and "can we
/// hear you?" over a card that heard nothing. [evidence] is the live camera or the live
/// meter, drawn between the question and the answer, so the user is vouching for
/// something the app has actually shown them — which is what FR-VID-02 asks for.
class SessionLobbyConfirmation extends StatelessWidget {
  const SessionLobbyConfirmation({
    super.key,
    required this.title,
    required this.confirmLabel,
    required this.isConfirmed,
    required this.onConfirm,
    required this.analyticsAction,
    this.evidence,
    this.note,
  });

  final String title;
  final String confirmLabel;
  final bool isConfirmed;
  final VoidCallback onConfirm;
  final String analyticsAction;

  /// What the user is being asked to judge: the camera, or the microphone's meter.
  /// Null draws the card as it was — which is what happens where no test could run.
  final Widget? evidence;

  /// One line under the evidence, saying what the app itself can tell: that it is still
  /// opening the camera, that it can hear you, or that the test could not start.
  final String? note;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return LobbyRow(
      state: isConfirmed ? CheckState.passed : CheckState.unknown,
      title: title,
      children: <Widget>[
        if (evidence != null) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          evidence!,
        ],
        if (note != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          // A live region: "we can hear you" arrives while the user is speaking, and a
          // screen reader must say so rather than leave the meter as the only report
          // (SF-30 — the bars are not readable).
          Semantics(
            liveRegion: true,
            child: Text(
              note!,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
        ],
        const SizedBox(height: AppSpacing.xs),
        if (isConfirmed)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: QStatusBadge(label: confirmLabel, tone: QStatusTone.success),
          )
        else
          QButton.secondary(
            label: confirmLabel,
            onPressed: onConfirm,
            analyticsAction: analyticsAction,
          ),
      ],
    );
  }
}

/// What the self-view is, for a screen reader: the lobby and the room say the same.
///
/// **Named for whoever is on the other side** (MQA-10, 2026-10-29). The host is the
/// notary or the lawyer, and was being told "this is how your notary will see you".
String sessionSelfViewLabel(
  AppL10n l10n, {
  required bool isHost,
  required bool isConsultation,
}) => isHost
    ? l10n.vidSelfViewLabelHost
    : isConsultation
    ? l10n.vidSelfViewLabelConsultation
    : l10n.vidSelfViewLabel;

/// The self-view: this device's camera, as the notary will see it (FR-VID-02).
///
/// **A fixed frame, not a fixed-height text box.** DES-20 forbids the second; this is a
/// picture, and a picture that reflows with the font scale is a picture that disappears on
/// the phone of the user who most needs to see it. The frame keeps its shape and the card
/// around it grows.
class SessionLobbySelfView extends StatelessWidget {
  const SessionLobbySelfView({
    super.key,
    required this.view,
    required this.semanticsLabel,
  });

  /// The live camera, built by the route so this file imports no SDK.
  final Widget view;

  final String semanticsLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      label: semanticsLabel,
      image: true,
      excludeSemantics: true,
      child: ClipRRect(
        borderRadius: AppRadius.cardAll,
        child: ColoredBox(
          color: theme.colorScheme.surfaceContainerHighest,
          child: AspectRatio(aspectRatio: 4 / 3, child: view),
        ),
      ),
    );
  }
}

/// What the microphone is hearing, right now (FR-VID-02).
///
/// Five bars rather than a number: the question is "is anything getting in?", and a bar
/// that moves while you speak answers it without asking the user to interpret a figure.
/// The words under it carry the same answer for anyone who cannot see them.
class SessionLobbyLevelMeter extends StatelessWidget {
  const SessionLobbyLevelMeter({
    super.key,
    required this.level,
    required this.isHearing,
  });

  /// The loudest band of the current input, 0..1.
  final double level;

  /// Whether a voice has been heard since the test opened — the bars go to the success
  /// tone once it has, so the answer survives the pause after the user stops speaking.
  final bool isHearing;

  static const int _bars = 5;
  static const double _barHeight = 28;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color lit = isHearing
        ? theme.colorScheme.primary
        : theme.colorScheme.onSurfaceVariant;
    final Color unlit = theme.colorScheme.outlineVariant;
    final double clamped = level.clamp(0, 1).toDouble();

    return ExcludeSemantics(
      child: Row(
        children: <Widget>[
          for (int bar = 0; bar < _bars; bar++) ...<Widget>[
            if (bar > 0) const SizedBox(width: AppSpacing.xxs),
            Expanded(
              child: SizedBox(
                height: _barHeight,
                child: Align(
                  alignment: Alignment.bottomCenter,
                  child: FractionallySizedBox(
                    heightFactor: _fillFor(bar, clamped),
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: clamped >= _thresholdFor(bar) ? lit : unlit,
                        borderRadius: AppRadius.controlAll,
                      ),
                      child: const SizedBox.expand(),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  /// Where a bar lights up. Spread across the range rather than evenly from zero, so a
  /// quiet room leaves the meter dark and an ordinary speaking voice reaches the top.
  static double _thresholdFor(int bar) => 0.04 + bar * 0.12;

  /// How tall a bar stands. A lit bar is full; an unlit one keeps a stub, because a meter
  /// that vanishes between syllables reads as broken rather than quiet.
  static double _fillFor(int bar, double level) =>
      level >= _thresholdFor(bar) ? 1 : 0.25;
}
