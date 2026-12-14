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
    this.detail,
  });

  final String role;
  final String name;
  final String? detail;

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
            if (detail != null)
              Text(
                detail!,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpacing.xs,
      children: <Widget>[
        for (int i = 0; i < tiles.length; i += 2)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: AppSpacing.xs,
            children: <Widget>[
              Expanded(child: tiles[i]),
              Expanded(
                child: i + 1 < tiles.length
                    ? tiles[i + 1]
                    : const SizedBox.shrink(),
              ),
            ],
          ),
      ],
    );
  }
}

/// The 24dp round mark that leads a checklist row, as web's `LobbyCheckRowIcon`: a
/// filled tick, a filled "!", or a ring. Each state has its own shape, so it survives a
/// greyscale render (SF-07). Nothing animates.
class LobbyStateMark extends StatelessWidget {
  const LobbyStateMark({super.key, required this.state});

  final CheckState state;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color? fill = switch (state) {
      CheckState.passed => context.semanticColors.success,
      CheckState.failed => theme.colorScheme.error,
      CheckState.checking || CheckState.unknown => null,
    };
    return ExcludeSemantics(
      child: Container(
        width: AppSizing.iconMd,
        height: AppSizing.iconMd,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: fill,
          border: fill != null
              ? null
              : Border.all(
                  width: state == CheckState.checking ? 3 : 2,
                  color: state == CheckState.checking
                      ? theme.colorScheme.primary
                      : theme.colorScheme.outline,
                ),
        ),
        child: fill == null
            ? null
            : Icon(
                state == CheckState.passed ? Icons.check : Icons.priority_high,
                size: AppSizing.iconSm,
                color: theme.colorScheme.surface,
              ),
      ),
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
    this.onRetry,
  });

  final CheckResult result;
  final VoidCallback? onOpenSettings;
  final VoidCallback? onVerifyIdentity;
  final VoidCallback? onRetry;
  final bool isVerifying;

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
    final bool canRetry =
        onRetry != null &&
        !result.needsVerification &&
        (result.state == CheckState.failed ||
            result.state == CheckState.unknown);

    return LobbyRow(
      state: result.state,
      title: name,
      // The words are spoken as one phrase; the buttons under them keep their own.
      status: Semantics(
        label: QSemantics.spoken(<String>[name, state, ?fix]),
        excludeSemantics: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              state,
              style: theme.textTheme.bodySmall?.copyWith(
                color: _colourFor(context, result.state),
                fontWeight: FontWeight.w600,
              ),
            ),
            if (fix != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xxs),
              Text(fix, style: theme.textTheme.bodySmall),
            ],
          ],
        ),
      ),
      children: <Widget>[
        Wrap(
          spacing: AppSizing.minNeighbourSpacing,
          runSpacing: AppSizing.minNeighbourSpacing,
          children: <Widget>[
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
            if (canRetry)
              QTapTarget(
                child: QSingleTap(
                  action: onRetry!,
                  builder: (BuildContext context, VoidCallback? activate) =>
                      TextButton.icon(
                        onPressed: activate,
                        icon: const Icon(Icons.refresh, size: AppSizing.iconSm),
                        label: Text(l10n.vidCheckAgain),
                      ),
                ),
              ),
          ],
        ),
      ],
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

/// Web's single "Camera and microphone" row: a small self-view, the microphone meter and
/// "Test again". Ready comes from the device checks; nothing is confirmed by hand.
class SessionLobbyMediaRow extends StatelessWidget {
  const SessionLobbyMediaRow({
    super.key,
    required this.camera,
    required this.microphone,
    required this.deviceCheck,
    required this.isHost,
    required this.isConsultation,
    required this.onOpenSettings,
    required this.onRetest,
  });

  final CheckResult camera;
  final CheckResult microphone;
  final LobbyDeviceCheck deviceCheck;
  final bool isHost;
  final bool isConsultation;
  final VoidCallback? onOpenSettings;
  final VoidCallback onRetest;

  static const double _thumbnail = 56;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final List<CheckState> states = <CheckState>[
      camera.state,
      microphone.state,
    ];
    final CheckState state = states.contains(CheckState.failed)
        ? CheckState.failed
        : states.contains(CheckState.checking)
        ? CheckState.checking
        : states.every((CheckState s) => s == CheckState.passed)
        ? CheckState.passed
        : CheckState.unknown;
    final List<String> fixes = <String>{
      ?camera.fixOf(l10n),
      ?microphone.fixOf(l10n),
    }.toList();
    // A failed or unrun check says so first, then the fix, as the other rows do.
    final String status = switch (state) {
      CheckState.passed =>
        'Camera and microphone are on. Speak to confirm the meter moves.',
      CheckState.checking => l10n.vidCheckChecking,
      CheckState.failed => l10n.vidCheckFailed,
      CheckState.unknown => l10n.vidCheckUnknown,
    };
    final String? cameraNote = deviceCheck.cameraNoteOf(l10n, isHost: isHost);
    final String? audioNote = deviceCheck.audioNoteOf(l10n, isHost: isHost);

    return LobbyRow(
      state: state,
      title: 'Camera and microphone',
      status: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            status,
            style: theme.textTheme.bodySmall?.copyWith(
              color: state == CheckState.failed
                  ? theme.colorScheme.error
                  : theme.colorScheme.onSurfaceVariant,
            ),
          ),
          for (final String fix in fixes)
            Text(fix, style: theme.textTheme.bodySmall),
        ],
      ),
      children: <Widget>[
        const SizedBox(height: AppSpacing.xs),
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: <Widget>[
            SizedBox(
              width: _thumbnail,
              height: _thumbnail,
              child: ClipRRect(
                borderRadius: AppRadius.controlAll,
                child: ColoredBox(
                  color: theme.colorScheme.surfaceContainerHighest,
                  child: deviceCheck.selfView == null
                      ? const Center(
                          child: QIcon(QIcons.camera, size: AppSizing.iconSm),
                        )
                      : Semantics(
                          label: sessionSelfViewLabel(
                            l10n,
                            isHost: isHost,
                            isConsultation: isConsultation,
                          ),
                          image: true,
                          excludeSemantics: true,
                          child: deviceCheck.selfView,
                        ),
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text('Microphone', style: theme.textTheme.labelLarge),
                  Text(
                    deviceCheck.isMicrophoneLive
                        ? 'Receiving audio'
                        : 'Waiting for access',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: deviceCheck.isMicrophoneLive
                          ? context.semanticColors.success
                          : theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  if (deviceCheck.isMicrophoneLive) ...<Widget>[
                    const SizedBox(height: AppSpacing.xxs),
                    SessionLobbyLevelMeter(
                      level: deviceCheck.level,
                      isHearing: deviceCheck.hasHeardVoice,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
        for (final String note in <String>[
          ?cameraNote,
          ?audioNote,
        ]) ...<Widget>[
          const SizedBox(height: AppSpacing.xxs),
          // A live region: "we can hear you" arrives while the user is speaking (SF-30).
          Semantics(
            liveRegion: true,
            child: Text(
              note,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
        ],
        const SizedBox(height: AppSizing.minNeighbourSpacing),
        Wrap(
          spacing: AppSizing.minNeighbourSpacing,
          runSpacing: AppSizing.minNeighbourSpacing,
          children: <Widget>[
            if ((camera.needsSettings || microphone.needsSettings) &&
                onOpenSettings != null)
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
            QTapTarget(
              child: QSingleTap(
                action: onRetest,
                builder: (BuildContext context, VoidCallback? activate) =>
                    TextButton.icon(
                      key: const Key('lobby-media-retest'),
                      onPressed: activate,
                      icon: const Icon(Icons.refresh, size: AppSizing.iconSm),
                      label: const Text('Test again'),
                    ),
              ),
            ),
          ],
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
