import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';

const List<int> _pngSignature = <int>[
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
];
const int _rgbaColorType = 6;
const int _eightBitDepth = 8;
const int _width = 780;
const int _height = 1688;

Future<void> validateNotarioScreenPack(
  WidgetTester tester, {
  required Directory directory,
  required List<String> expectedNames,
}) async {
  final List<String> actualNames =
      directory
          .listSync()
          .map((FileSystemEntity entity) => _leaf(entity.path))
          .toList()
        ..sort();
  final List<String> sortedExpected = List<String>.of(expectedNames)..sort();
  if (!_sameStrings(actualNames, sortedExpected)) {
    throw StateError(
      'Screen-pack contents differ. Expected $sortedExpected; got $actualNames',
    );
  }
  _validateContinuousNames(expectedNames);

  final Set<String> hashes = <String>{};
  for (final String name in expectedNames) {
    final File file = File('${directory.path}/$name');
    final Uint8List bytes = file.readAsBytesSync();
    _validateHeader(bytes, name);

    final ui.Codec? codec = await tester.runAsync(
      () => ui.instantiateImageCodec(bytes),
    );
    if (codec == null) throw StateError('$name did not decode');
    final ui.FrameInfo? frame = await tester.runAsync(codec.getNextFrame);
    if (frame == null) {
      codec.dispose();
      throw StateError('$name decoded without a frame');
    }
    final bool exactSize =
        frame.image.width == _width && frame.image.height == _height;
    frame.image.dispose();
    codec.dispose();
    if (!exactSize) throw StateError('$name is not ${_width}x$_height');

    final String hash = sha256.convert(bytes).toString();
    if (!hashes.add(hash)) {
      throw StateError('$name duplicates another screen image');
    }
  }
}

Future<void> validatePngContainsDarkInk(
  WidgetTester tester, {
  required File file,
  required ui.Rect physicalRegion,
}) async {
  final Uint8List bytes = file.readAsBytesSync();
  final ui.Codec? codec = await tester.runAsync(
    () => ui.instantiateImageCodec(bytes),
  );
  if (codec == null) throw StateError('${file.path} did not decode');
  final ui.FrameInfo? frame = await tester.runAsync(codec.getNextFrame);
  if (frame == null) {
    codec.dispose();
    throw StateError('${file.path} decoded without a frame');
  }
  final ByteData? rgba = await tester.runAsync<ByteData?>(
    () => frame.image.toByteData(format: ui.ImageByteFormat.rawRgba),
  );
  frame.image.dispose();
  codec.dispose();
  if (rgba == null) throw StateError('${file.path} has no RGBA pixels');

  final int left = physicalRegion.left.floor();
  final int top = physicalRegion.top.floor();
  final int right = physicalRegion.right.ceil();
  final int bottom = physicalRegion.bottom.ceil();
  int darkPixels = 0;
  for (int y = top; y < bottom; y++) {
    for (int x = left; x < right; x++) {
      final int offset = (y * _width + x) * 4;
      if (rgba.getUint8(offset) < 100 &&
          rgba.getUint8(offset + 1) < 100 &&
          rgba.getUint8(offset + 2) < 100) {
        darkPixels++;
      }
    }
  }
  if (darkPixels < 20) {
    throw StateError('${file.path} is blank in $physicalRegion');
  }
}

void _validateHeader(Uint8List bytes, String name) {
  if (bytes.length < 29 || !_hasSignature(bytes)) {
    throw StateError('$name is not a PNG');
  }
  final ByteData header = ByteData.sublistView(bytes);
  final String chunk = String.fromCharCodes(bytes.sublist(12, 16));
  final bool validHeader =
      header.getUint32(8) == 13 &&
      chunk == 'IHDR' &&
      header.getUint32(16) == _width &&
      header.getUint32(20) == _height &&
      bytes[24] == _eightBitDepth &&
      bytes[25] == _rgbaColorType;
  if (!validHeader) {
    throw StateError('$name must be an 8-bit RGBA ${_width}x$_height PNG');
  }
}

bool _hasSignature(Uint8List bytes) {
  for (int index = 0; index < _pngSignature.length; index++) {
    if (bytes[index] != _pngSignature[index]) return false;
  }
  return true;
}

void _validateContinuousNames(List<String> names) {
  for (int index = 0; index < names.length; index++) {
    final String prefix = '${index + 1}'.padLeft(2, '0');
    if (!names[index].startsWith('$prefix-')) {
      throw StateError(
        'Screen-pack numbering is not continuous at ${names[index]}',
      );
    }
  }
}

bool _sameStrings(List<String> left, List<String> right) {
  if (left.length != right.length) return false;
  for (int index = 0; index < left.length; index++) {
    if (left[index] != right[index]) return false;
  }
  return true;
}

String _leaf(String path) => path.split(Platform.pathSeparator).last;
