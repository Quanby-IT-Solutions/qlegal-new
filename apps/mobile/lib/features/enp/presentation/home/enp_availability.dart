import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// On-device only ENP request-alert preference (spec §9.4 / mockup 20).
/// No server call — pop-up hosts (cl-deck) read the same keys.
enum EnpAvailabilityMode { available, doNotDisturb, paused }

class EnpAvailabilityState {
  const EnpAvailabilityState({
    required this.mode,
    this.pauseUntil,
    this.sound = true,
    this.vibrate = true,
  });

  final EnpAvailabilityMode mode;
  final DateTime? pauseUntil;
  final bool sound;
  final bool vibrate;

  bool get isAvailable {
    if (mode == EnpAvailabilityMode.available) return true;
    if (mode == EnpAvailabilityMode.paused) {
      final DateTime? until = pauseUntil;
      return until != null && !until.isAfter(DateTime.now());
    }
    return false;
  }

  EnpAvailabilityState copyWith({
    EnpAvailabilityMode? mode,
    DateTime? pauseUntil,
    bool clearPause = false,
    bool? sound,
    bool? vibrate,
  }) => EnpAvailabilityState(
    mode: mode ?? this.mode,
    pauseUntil: clearPause ? null : (pauseUntil ?? this.pauseUntil),
    sound: sound ?? this.sound,
    vibrate: vibrate ?? this.vibrate,
  );
}

class EnpAvailabilityNotifier extends Notifier<EnpAvailabilityState> {
  static const String modeKey = 'enp_availability_mode';
  static const String pauseUntilKey = 'enp_availability_pause_until';
  static const String soundKey = 'enp_availability_sound';
  static const String vibrateKey = 'enp_availability_vibrate';

  SharedPreferences get _prefs => ref.read(sharedPreferencesProvider);

  @override
  EnpAvailabilityState build() => _read();

  EnpAvailabilityState _read() {
    final SharedPreferences prefs = _prefs;
    final String raw = prefs.getString(modeKey) ?? 'available';
    EnpAvailabilityMode mode = EnpAvailabilityMode.available;
    for (final EnpAvailabilityMode m in EnpAvailabilityMode.values) {
      if (m.name == raw) mode = m;
    }
    final int? pauseMs = prefs.getInt(pauseUntilKey);
    final DateTime? pauseUntil = pauseMs == null
        ? null
        : DateTime.fromMillisecondsSinceEpoch(pauseMs);
    // Expired pause falls back to available.
    if (mode == EnpAvailabilityMode.paused &&
        (pauseUntil == null || !pauseUntil.isAfter(DateTime.now()))) {
      mode = EnpAvailabilityMode.available;
    }
    return EnpAvailabilityState(
      mode: mode,
      pauseUntil: pauseUntil,
      sound: prefs.getBool(soundKey) ?? true,
      vibrate: prefs.getBool(vibrateKey) ?? true,
    );
  }

  Future<void> save(EnpAvailabilityState next) async {
    final SharedPreferences prefs = _prefs;
    await prefs.setString(modeKey, next.mode.name);
    if (next.pauseUntil == null) {
      await prefs.remove(pauseUntilKey);
    } else {
      await prefs.setInt(
        pauseUntilKey,
        next.pauseUntil!.millisecondsSinceEpoch,
      );
    }
    await prefs.setBool(soundKey, next.sound);
    await prefs.setBool(vibrateKey, next.vibrate);
    state = next;
  }
}

final enpAvailabilityProvider =
    NotifierProvider<EnpAvailabilityNotifier, EnpAvailabilityState>(
      EnpAvailabilityNotifier.new,
    );

/// Compact Home pill: current state + Change.
class EnpAvailabilityPill extends ConsumerWidget {
  const EnpAvailabilityPill({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final EnpAvailabilityState avail = ref.watch(enpAvailabilityProvider);
    final (String label, Color dot) = switch (avail.mode) {
      EnpAvailabilityMode.available => (
        l10n.enpHomeAvailableForRequests,
        AppSemanticColors.success,
      ),
      EnpAvailabilityMode.doNotDisturb => (
        l10n.enpHomeDoNotDisturb,
        AppSemanticColors.warning,
      ),
      EnpAvailabilityMode.paused => (
        l10n.enpHomePausedUntil(
          avail.pauseUntil == null
              ? ''
              : TimeOfDay.fromDateTime(avail.pauseUntil!).format(context),
        ),
        AppSemanticColors.warning,
      ),
    };
    return Material(
      key: const Key('enp-home-availability'),
      color: theme.colorScheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: AppRadius.pillAll,
        side: BorderSide(color: theme.colorScheme.outlineVariant),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => showEnpAvailabilitySheet(context, ref),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          child: Row(
            children: <Widget>[
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(color: dot, shape: BoxShape.circle),
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  label,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Text(
                l10n.enpHomeAvailabilityChange,
                style: theme.textTheme.labelLarge?.copyWith(
                  color: AppPalette.royalBlue,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

Future<void> showEnpAvailabilitySheet(BuildContext context, WidgetRef ref) {
  return showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    useSafeArea: true,
    isScrollControlled: true,
    showDragHandle: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.sheet)),
    ),
    builder: (BuildContext sheet) => const _AvailabilitySheet(),
  );
}

class _AvailabilitySheet extends ConsumerStatefulWidget {
  const _AvailabilitySheet();

  @override
  ConsumerState<_AvailabilitySheet> createState() => _AvailabilitySheetState();
}

class _AvailabilitySheetState extends ConsumerState<_AvailabilitySheet> {
  late EnpAvailabilityMode _mode;
  late bool _sound;
  late bool _vibrate;

  @override
  void initState() {
    super.initState();
    final EnpAvailabilityState current = ref.read(enpAvailabilityProvider);
    _mode = current.mode;
    _sound = current.sound;
    _vibrate = current.vibrate;
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final DateTime pauseUntil = DateTime.now().add(const Duration(hours: 1));
    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.xs,
        AppSpacing.md,
        AppSpacing.md + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  l10n.enpHomeRequestAlertsTitle,
                  style: theme.textTheme.titleLarge?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              IconButton(
                tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.close),
              ),
            ],
          ),
          Text(
            l10n.enpHomeRequestAlertsBody,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          _option(
            mode: EnpAvailabilityMode.available,
            icon: Icons.notifications_active_outlined,
            title: l10n.enpHomeAvailOptionAvailable,
            subtitle: l10n.enpHomeAvailOptionAvailableSub,
          ),
          _option(
            mode: EnpAvailabilityMode.doNotDisturb,
            icon: Icons.remove_circle_outline,
            title: l10n.enpHomeAvailOptionDnd,
            subtitle: l10n.enpHomeAvailOptionDndSub,
          ),
          _option(
            mode: EnpAvailabilityMode.paused,
            icon: Icons.schedule_outlined,
            title: l10n.enpHomeAvailOptionPause,
            subtitle: l10n.enpHomeAvailOptionPauseSub(
              TimeOfDay.fromDateTime(pauseUntil).format(context),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            l10n.enpHomeAlertStyle.toUpperCase(),
            style: theme.textTheme.labelSmall?.copyWith(
              color: AppSemanticColors.textSecondary,
              letterSpacing: 0.8,
              fontWeight: FontWeight.w700,
            ),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(l10n.enpHomeAlertSound),
            value: _sound,
            onChanged: (bool v) => setState(() => _sound = v),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(l10n.enpHomeAlertVibrate),
            value: _vibrate,
            onChanged: (bool v) => setState(() => _vibrate = v),
          ),
          const SizedBox(height: AppSpacing.sm),
          FilledButton(
            key: const Key('enp-availability-save'),
            onPressed: () async {
              final EnpAvailabilityState next = EnpAvailabilityState(
                mode: _mode,
                pauseUntil: _mode == EnpAvailabilityMode.paused
                    ? pauseUntil
                    : null,
                sound: _sound,
                vibrate: _vibrate,
              );
              await ref.read(enpAvailabilityProvider.notifier).save(next);
              if (context.mounted) Navigator.pop(context);
            },
            child: Text(l10n.enpHomeAvailabilitySave),
          ),
        ],
      ),
    );
  }

  Widget _option({
    required EnpAvailabilityMode mode,
    required IconData icon,
    required String title,
    required String subtitle,
  }) {
    final ThemeData theme = Theme.of(context);
    final bool selected = _mode == mode;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: Material(
        color: theme.colorScheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.field),
          side: BorderSide(
            color: selected ? AppPalette.royalBlue : theme.colorScheme.outlineVariant,
            width: selected ? 2 : 1,
          ),
        ),
        child: InkWell(
          onTap: () => setState(() => _mode = mode),
          borderRadius: BorderRadius.circular(AppRadius.field),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: <Widget>[
                Icon(icon, color: AppPalette.royalBlue),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        title,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        subtitle,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                Icon(
                  selected ? Icons.check_circle : Icons.circle_outlined,
                  color: selected
                      ? AppPalette.royalBlue
                      : AppSemanticColors.textSecondary,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
