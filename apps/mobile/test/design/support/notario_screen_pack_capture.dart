import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

const String _temporaryPrefix = 'notarioph-screen-pack-current-';

/// A destination proven empty when this test run created it.
class ScreenPackRunOutput {
  ScreenPackRunOutput._({required this.directory, required this.isTemporary})
    : runId = _runId(directory);

  factory ScreenPackRunOutput.create({String? configuredPath}) {
    final String configured = configuredPath?.trim() ?? '';
    if (configured.isEmpty) {
      return ScreenPackRunOutput._(
        directory: Directory.systemTemp.createTempSync(_temporaryPrefix),
        isTemporary: true,
      );
    }

    final Directory directory = Directory(configured).absolute;
    if (directory.existsSync()) {
      throw StateError(
        'Screen-pack output must be a new path: ${directory.path}',
      );
    }
    directory.createSync();
    if (directory.listSync().isNotEmpty) {
      throw StateError('Screen-pack output was not empty: ${directory.path}');
    }
    return ScreenPackRunOutput._(directory: directory, isTemporary: false);
  }

  final Directory directory;
  final bool isTemporary;
  final String runId;

  /// Deletes only directories this class created directly under the system temp root.
  void disposeTemporary() {
    if (!isTemporary || !directory.existsSync()) return;
    final String parent = directory.parent.absolute.path;
    final String temp = Directory.systemTemp.absolute.path;
    final String leaf = _leaf(directory.path);
    if (parent != temp || !leaf.startsWith(_temporaryPrefix)) {
      throw StateError(
        'Refusing unsafe screen-pack cleanup: ${directory.path}',
      );
    }
    directory.deleteSync(recursive: true);
  }
}

Future<File> captureNotarioScreenPackEntry(
  WidgetTester tester, {
  required String runId,
  required String name,
  required Directory outputDirectory,
  required WidgetBuilder builder,
  ScrollController? ancestorPrimaryScrollController,
}) async {
  if (_leaf(name) != name || !name.endsWith('.png')) {
    throw ArgumentError.value(name, 'name', 'must be one PNG filename');
  }
  final String stem = name.substring(0, name.length - '.png'.length);
  final String evidenceName = 'notario-screen-pack-current/$runId/$stem';
  final File source = File('$kEvidenceDir/$evidenceName@100.png');
  if (source.existsSync()) {
    throw StateError(
      'Current-run evidence path already exists: ${source.path}',
    );
  }
  final File destination = File('${outputDirectory.path}/$name');
  if (destination.existsSync()) {
    throw StateError('Current-run output already exists: ${destination.path}');
  }

  Widget inheritedBuilder(BuildContext _) {
    Widget frame = _FreshPrimaryScrollScope(
      key: ValueKey<String>(evidenceName),
      builder: builder,
    );
    if (ancestorPrimaryScrollController != null) {
      frame = PrimaryScrollController(
        controller: ancestorPrimaryScrollController,
        child: frame,
      );
    }
    return frame;
  }

  await SnapshotHarness.verify(
    tester,
    name: evidenceName,
    builder: inheritedBuilder,
    scales: const <double>[1],
    locale: AppLocale.english,
    checkGuardRail: false,
    checkAccessibility: false,
    surfaceSize: const Size(390, 844),
    chrome: PumpChrome.page,
    capturePadding: EdgeInsets.zero,
  );
  if (!source.existsSync()) {
    throw StateError('Current run did not capture $name');
  }
  return source.copySync(destination.path);
}

String _runId(Directory directory) =>
    directory.absolute.path.replaceAll(RegExp('[^A-Za-z0-9_-]'), '_');

String _leaf(String path) => path.split(Platform.pathSeparator).last;

class _FreshPrimaryScrollScope extends StatefulWidget {
  const _FreshPrimaryScrollScope({super.key, required this.builder});

  final WidgetBuilder builder;

  @override
  State<_FreshPrimaryScrollScope> createState() =>
      _FreshPrimaryScrollScopeState();
}

class _FreshPrimaryScrollScopeState extends State<_FreshPrimaryScrollScope> {
  final ScrollController controller = ScrollController(keepScrollOffset: false);

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PrimaryScrollController(
    controller: controller,
    child: Builder(builder: widget.builder),
  );
}
