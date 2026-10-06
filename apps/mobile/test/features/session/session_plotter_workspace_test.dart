import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/session/presentation/widgets/session_plotter_workspace.dart';
import '../../support/harness.dart';

void main() {
  for (final size in [
    const Size(390, 700),
    const Size(320, 568),
    const Size(844, 300),
  ]) {
    testWidgets('editor receives unscaled placement coordinates at $size', (
      tester,
    ) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final points = <Offset>[];
      await pumpComponentRaw(
        tester,
        SessionPlotterWorkspace(
          child: Listener(
            key: const Key('editor'),
            behavior: HitTestBehavior.opaque,
            onPointerDown: (event) => points.add(event.localPosition),
            onPointerUp: (event) => points.add(event.localPosition),
            child: const ColoredBox(color: Colors.white),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final editor = find.byKey(const Key('editor'));
      expect(tester.getSize(editor), size);
      final origin = tester.getTopLeft(editor);
      // A native editor must see the same drag coordinates as the visible view.
      final gesture = await tester.startGesture(origin + const Offset(80, 80));
      await gesture.moveTo(origin + const Offset(180, 130));
      await gesture.up();
      expect(points, [const Offset(80, 80), const Offset(180, 130)]);
      expect(find.text('Fit'), findsNothing);
      expect(find.textContaining('Use Standard Fields'), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }
}
