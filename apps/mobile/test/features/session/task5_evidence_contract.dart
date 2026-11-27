import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

const Size task5SurfaceSize = Size(390, 844);
const Size task5PhysicalEvidenceSize = Size(780, 1688);

Future<void> expectTask5EvidenceFrames(
  WidgetTester tester,
  Iterable<String> names,
) async {
  for (final String name in names) {
    final File file = File('build/evidence/$name.png');
    expect(file.existsSync(), isTrue, reason: '$name was not captured');
    final ui.Codec? codec = await tester.runAsync(
      () => ui.instantiateImageCodec(file.readAsBytesSync()),
    );
    expect(codec, isNotNull, reason: '$name could not be decoded');
    final ui.FrameInfo? frame = await tester.runAsync(codec!.getNextFrame);
    expect(frame, isNotNull, reason: '$name has no PNG frame');
    final Size actual = Size(
      frame!.image.width.toDouble(),
      frame.image.height.toDouble(),
    );
    frame.image.dispose();
    codec.dispose();
    expect(actual, task5PhysicalEvidenceSize, reason: name);
  }
}

Iterable<String> task5ScaleFrames(String stem) sync* {
  for (final int percent in <int>[100, 150, 200]) {
    yield '$stem@$percent';
  }
}
