import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:shared_preferences/shared_preferences.dart';

part 'text_scale_storage_service.g.dart';

/// Persists the chosen text size (SF-02 — "persisted across sessions").
///
/// Stored by [AppTextScale.key] rather than by index or by raw factor: an index would
/// silently become a different step if the list ever changed, and a raw factor would
/// resurrect a step that no longer exists. A senior user who has found a size they can
/// read should never have to find it twice.
class TextScaleStorageService {
  TextScaleStorageService(this._prefs);

  final SharedPreferences _prefs;

  static const String _textScaleKey = 'text_scale';

  /// The stored step, or `null` if none was chosen or the stored key is unknown.
  AppTextScale? getTextScale() =>
      AppTextScale.fromKey(_prefs.getString(_textScaleKey));

  Future<void> setTextScale(AppTextScale scale) =>
      _prefs.setString(_textScaleKey, scale.key);

  Future<void> clear() => _prefs.remove(_textScaleKey);
}

/// Provider for [TextScaleStorageService].
@Riverpod(keepAlive: true)
TextScaleStorageService textScaleStorageService(Ref ref) =>
    TextScaleStorageService(ref.watch(sharedPreferencesProvider));
