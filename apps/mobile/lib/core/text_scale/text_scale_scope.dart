import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_provider.dart';

/// Applies the effective text scale to everything below it (SF-02, SF-03).
///
/// Mounted once, immediately inside `MaterialApp.builder`, which is the only place that
/// is both above every screen and below the `MediaQuery` the platform provides. Anywhere
/// higher and there is no OS scale to combine with; anywhere lower and a screen could be
/// built that misses it.
///
/// **Why an override rather than scaling the type scale.** Multiplying the font sizes in
/// `AppTypeScale` would produce the same glyph sizes and nothing else: `MediaQuery`'s
/// scaler is what Flutter's own widgets, the semantics layer and every `Text` created by a
/// package read. Overriding it means a third-party widget scales too, and DES-20's "no
/// fixed-height text containers" stays a property of the layout rather than of a constant.
class TextScaleScope extends ConsumerWidget {
  const TextScaleScope({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppTextScale scale = ref.watch(textScaleControllerProvider);
    final MediaQueryData media = MediaQuery.of(context);

    return MediaQuery(
      data: media.copyWith(textScaler: scale.applyTo(media.textScaler)),
      child: child,
    );
  }
}

/// The scale actually in effect, for a control that wants to show it.
///
/// Reads the ambient [MediaQuery], so it reports what is really being rendered — the OS
/// scale and the in-app step already combined — rather than the stored preference.
double effectiveTextScaleOf(BuildContext context) =>
    MediaQuery.textScalerOf(context).scale(1);
