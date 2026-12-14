import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// One person on the stage, as web's compact tiles draw them.
class SessionStageTile {
  const SessionStageTile({
    required this.id,
    required this.name,
    this.isMuted = false,
    this.isSpeaking = false,
    this.video,
  });

  final String id;
  final String name;
  final bool isMuted;
  final bool isSpeaking;

  /// Null while their camera is off.
  final Widget? video;

  /// What a screen reader says for the tile.
  String get spoken => isMuted ? '$name, muted' : name;
}

/// The name and microphone state written over a tile.
class SessionNameChip extends StatelessWidget {
  const SessionNameChip({super.key, required this.tile});

  final SessionStageTile tile;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: AppPalette.black.withValues(alpha: 0.6),
      borderRadius: AppRadius.pillAll,
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xs,
        vertical: AppSpacing.xxs,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: AppSpacing.xxs,
        children: <Widget>[
          if (tile.isMuted)
            const Icon(
              Icons.mic_off,
              size: AppSizing.iconSm,
              color: AppPalette.white,
            ),
          Flexible(
            child: Text(
              tile.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(
                context,
              ).textTheme.labelSmall?.copyWith(color: AppPalette.white),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Everyone who is not on the main stage, swiped sideways; a tap pins them there.
class SessionStageStrip extends StatelessWidget {
  const SessionStageStrip({
    super.key,
    required this.tiles,
    required this.onPin,
  });

  final List<SessionStageTile> tiles;
  final ValueChanged<String> onPin;

  static const double height = 96;
  static const double _tileWidth = 96;

  @override
  Widget build(BuildContext context) => SizedBox(
    key: const Key('session-stage-strip'),
    height: height,
    child: ListView.separated(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.all(AppSpacing.xxs),
      itemCount: tiles.length,
      separatorBuilder: (_, _) =>
          const SizedBox(width: AppSizing.minNeighbourSpacing),
      itemBuilder: (BuildContext context, int i) {
        final SessionStageTile tile = tiles[i];
        return Semantics(
          label: 'Pin ${tile.spoken}',
          button: true,
          excludeSemantics: true,
          onTap: () => onPin(tile.id),
          child: GestureDetector(
            onTap: () => onPin(tile.id),
            child: Container(
              key: Key('session-strip-${tile.id}'),
              width: _tileWidth,
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: AppPalette.white.withValues(alpha: 0.08),
                borderRadius: AppRadius.controlAll,
              ),
              foregroundDecoration: BoxDecoration(
                borderRadius: AppRadius.controlAll,
                border: Border.all(
                  width: 2,
                  color: tile.isSpeaking
                      ? context.semanticColors.success
                      : AppPalette.white.withValues(alpha: 0.15),
                ),
              ),
              child: Stack(
                fit: StackFit.expand,
                children: <Widget>[
                  ?tile.video,
                  Positioned(
                    left: AppSpacing.xxs,
                    right: AppSpacing.xxs,
                    bottom: AppSpacing.xxs,
                    child: Align(
                      alignment: Alignment.bottomLeft,
                      child: SessionNameChip(tile: tile),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    ),
  );
}
