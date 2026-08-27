import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/services/storage/text_scale_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'text_scale_provider.g.dart';

/// The text-scaling engine (SF-02, SF-03).
///
/// DOMAIN-MODEL's engines-vs-controls rule: "FND-2 owns the text-scaling engine and LOC-1
/// the locale engine; SET-1 owns only the Settings controls that drive them." This is the
/// engine. `FR-SET-01`'s RTM row belongs to SET-1; `SF-02` — the capability — belongs here.
///
/// The acceptance criterion is that a step "applies instantly app-wide and persists across
/// sessions". Both halves are structural rather than remembered: [TextScaleScope] wraps the
/// whole app and watches this provider, so a change rebuilds every text in one frame, and
/// [setTextScale] writes to storage before it updates state, so a crash between the two
/// cannot leave the screen and the store disagreeing.
@Riverpod(keepAlive: true)
class TextScaleController extends _$TextScaleController {
  @override
  AppTextScale build() =>
      ref.watch(textScaleStorageServiceProvider).getTextScale() ??
      AppTextScale.fallback;

  /// Applies a step app-wide and persists it.
  Future<void> setTextScale(AppTextScale scale) async {
    await ref.read(textScaleStorageServiceProvider).setTextScale(scale);
    state = scale;
  }

  /// Returns to deferring entirely to the OS font scale.
  Future<void> reset() async {
    await ref.read(textScaleStorageServiceProvider).clear();
    state = AppTextScale.fallback;
  }
}

/// Every step a control may offer, in order (SET-1 reads this to build its list).
@riverpod
List<AppTextScale> textScaleSteps(Ref ref) => AppTextScale.values;
