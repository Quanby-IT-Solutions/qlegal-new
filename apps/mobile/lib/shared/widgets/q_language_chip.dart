import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// The compact language control on the welcome screen (SF-16, SF-26, FR-SET-02).
///
/// **It draws nothing while there is only one language, and that is the whole design.**
/// What ships today is English: `AppLocale.selectable` is derived from the catalogue, and
/// Filipino and Taglish are Annex E open item **#10**, awaiting Client-supplied content.
/// A globe that opens a menu of one item is precisely what `app_locales.dart` calls a dead
/// end — "a language control that silently falls back to English is a dead end (SF-26),
/// not a feature" — so this renders as nothing until there is a real choice to offer.
///
/// **And it appears on its own when there is.** The threshold is the length of
/// [selectableLocalesProvider], which is derived from the bundled catalogue. Dropping
/// `app_fil.arb` into `arb/` makes this control appear with no edit here and none at the
/// call site — the same property `AppLocale.supported` was built to have.
///
/// This is a *shortcut*, not the language feature. SET-1 owns the real control; FR-SET-02's
/// RTM row belongs there, and this claims none of it. It exists because a user who cannot
/// read English cannot navigate to Settings to say so — which is the one moment a shortcut
/// earns its place.
class QLanguageChip extends ConsumerWidget {
  const QLanguageChip({super.key, this.nameOf});

  /// How to name a locale in a menu row.
  ///
  /// Supplied by the caller because naming a language *in its own language* is SET-1's
  /// catalogue work, not this widget's. Null falls back to the BCP-47 tag, which is
  /// honest rather than pretty and is never seen today — the control is hidden while
  /// English is the only locale.
  final String Function(Locale locale)? nameOf;

  /// The short form drawn in the chip itself — "EN", "FIL".
  ///
  /// The language subtag rather than the country: the chip says which *language* the app
  /// is in, and `en-PH` (Taglish) is still English to the user reading the chip.
  static String shortCode(Locale locale) => locale.languageCode.toUpperCase();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final List<Locale> selectable = ref.watch(selectableLocalesProvider);
    if (selectable.length < 2) return const SizedBox.shrink();

    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Locale current = ref.watch(localeControllerProvider);

    return QTapTarget(
      child: PopupMenuButton<Locale>(
        tooltip: l10n.setLanguage,
        // Named and valued, so the control announces what it is *and* what it currently
        // says — a chip reading only "Language" tells a screen-reader user nothing about
        // which language is active (SF-30).
        onSelected: (Locale locale) =>
            ref.read(localeControllerProvider.notifier).setLocale(locale),
        itemBuilder: (BuildContext context) => <PopupMenuEntry<Locale>>[
          for (final Locale locale in selectable)
            CheckedPopupMenuItem<Locale>(
              value: locale,
              checked: locale == current,
              child: Text(nameOf?.call(locale) ?? AppLocale.tag(locale)),
            ),
        ],
        child: Semantics(
          button: true,
          label: l10n.setLanguage,
          value: shortCode(current),
          excludeSemantics: true,
          child: Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.sm,
              vertical: AppSpacing.xs,
            ),
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainerLowest,
              borderRadius: AppRadius.pillAll,
              border: Border.all(
                color: theme.colorScheme.outlineVariant,
                width: AppSizing.borderWidth,
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Icon(
                  Icons.language,
                  size: AppSizing.iconSm,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: AppSpacing.xxs),
                Text(
                  shortCode(current),
                  style: theme.textTheme.labelLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Icon(
                  Icons.expand_more,
                  size: AppSizing.iconSm,
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
