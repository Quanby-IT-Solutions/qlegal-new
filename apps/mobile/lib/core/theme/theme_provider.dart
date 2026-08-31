import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'theme_provider.g.dart';

/// Whether a dark appearance may be selected by the user.
///
/// **Approved by the product owner on 2026-08-31** — Annex E open item #11, confirmed
/// (`WN-138`).
///
/// It was `false` for the reason DES-03/DES-04 give: Annex A and Annex A-2 are light-only
/// and binding under DES-01, DES-30 requires delivery in light "and **any approved** dark
/// appearance", and shipping one unapproved would be a design deviation resolved
/// unilaterally. `AppTheme.dark()` was built and contrast-checked throughout regardless,
/// because `open-items.md` #11 records that FND-1 owes the dark-mode legibility check
/// either way — which is why confirming #11 flips this constant and nothing else changes.
///
/// **Token pairings are not the whole check.** They prove the palette legible; they cannot
/// see a screen that sets a colour of its own on a fixed surface, which is exactly what
/// `WN-135` was. Raised as `WN-008`, answered here.
const bool darkAppearanceEnabled = true;

/// The app's appearance selection.
///
/// The template this repository started from offered a six-way brand-palette picker.
/// That is incompatible with DES-12 — there is one approved palette — so the picker is
/// gone and only the light/dark axis remains, itself pinned by [darkAppearanceEnabled].
@Riverpod(keepAlive: true)
class ThemeController extends _$ThemeController {
  @override
  ThemeMode build() {
    if (!darkAppearanceEnabled) return ThemeMode.light;
    return ref.watch(themeStorageServiceProvider).getThemeMode() ??
        ThemeMode.system;
  }

  /// Sets the appearance and persists it.
  ///
  /// Callable only once open item #11 is confirmed; until then there is no approved
  /// dark appearance for it to select, and a control that silently does nothing is worse
  /// than no control (SF-26).
  Future<void> setThemeMode(ThemeMode mode) async {
    assert(
      darkAppearanceEnabled,
      'Dark appearance is not approved — Annex E open item #11 is unconfirmed. '
      'See darkAppearanceEnabled and written-notes.md WN-008.',
    );
    if (!darkAppearanceEnabled) return;
    await ref.read(themeStorageServiceProvider).setThemeMode(mode);
    state = mode;
  }
}

/// The current appearance mode.
@riverpod
ThemeMode themeMode(Ref ref) => ref.watch(themeControllerProvider);

/// The shipped light theme, built from FND-1 tokens.
@riverpod
ThemeData lightTheme(Ref ref) => AppTheme.light();

/// The dark theme — built and contrast-checked, unreachable while
/// [darkAppearanceEnabled] is `false`. See `WN-008`.
@riverpod
ThemeData darkTheme(Ref ref) => AppTheme.dark();
