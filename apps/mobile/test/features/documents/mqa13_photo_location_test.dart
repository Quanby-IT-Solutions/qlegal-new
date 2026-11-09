import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:image_picker/image_picker.dart';

import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/photo_location.dart';

/// MQA-13 AC (iOS walk, 2026-11-09, `1109-31`): a receipt chosen from Photos showed
/// "Location Is Included" and was uploaded with where it was taken. The picker now sends a
/// copy without the GPS block; the orientation, and the pixels, are kept.
void main() {
  const int orientation = 0x0112;

  Uint8List photoWithLocation() {
    final img.Image image = img.Image(width: 8, height: 4);
    img.fill(image, color: img.ColorRgb8(200, 30, 30));
    final Uint8List jpeg = img.encodeJpg(image);
    final img.ExifData exif = img.ExifData();
    exif.imageIfd[orientation] = img.IfdValueShort(6);
    exif.gpsIfd['GPSLatitudeRef'] = img.IfdValueAscii('N');
    exif.gpsIfd['GPSLatitude'] = img.IfdValueRational(14, 1);
    return img.injectJpgExif(jpeg, exif)!;
  }

  test('the fixture really carries a location and an orientation', () {
    final img.ExifData exif = img.decodeJpgExif(photoWithLocation())!;
    expect(exif.imageIfd.sub.containsKey('gps'), isTrue);
    expect(exif.imageIfd[orientation]?.toInt(), 6);
  });

  test('MQA13-AC the location goes, the orientation stays', () {
    final Uint8List cleaned = jpegWithoutLocation(photoWithLocation())!;
    final img.ExifData exif = img.decodeJpgExif(cleaned)!;
    expect(exif.imageIfd.sub.containsKey('gps'), isFalse);
    expect(exif.imageIfd[orientation]?.toInt(), 6);
    // The 8x4 photo still decodes upright as 4x8: orientation 6 is honoured, so a page
    // photographed sideways arrives the way it was held.
    final img.Image upright = img.decodeJpg(cleaned)!;
    expect((upright.width, upright.height), (4, 8));
  });

  test('a photo with no location is left alone', () {
    final Uint8List plain = img.encodeJpg(img.Image(width: 4, height: 4));
    expect(jpegWithoutLocation(plain), isNull);
    expect(jpegWithoutLocation(Uint8List.fromList(<int>[1, 2, 3])), isNull);
  });

  test(
    'MQA13-AC a receipt from the library is sent without its location, original untouched',
    () async {
      final Directory dir = await Directory.systemTemp.createTemp('mqa13-ac');
      addTearDown(() => dir.delete(recursive: true));
      final File original = File('${dir.path}/IMG_0001.jpg')
        ..writeAsBytesSync(photoWithLocation());
      final Uint8List before = original.readAsBytesSync();

      final PlatformDocumentPicker picker = PlatformDocumentPicker(
        gallery: () async => XFile(original.path, name: 'IMG_0001.jpg'),
        tempDir: () async => dir,
      );
      final DocumentChoice choice = await picker.fromLibrary();

      expect(choice, isA<ChosenDocument>());
      final ChosenDocument chosen = choice as ChosenDocument;
      expect(chosen.path, isNot(original.path));
      expect(chosen.displayName, 'IMG_0001.jpg');
      expect(chosen.mimeType, 'image/jpeg');
      final img.ExifData sent = img.decodeJpgExif(
        File(chosen.path).readAsBytesSync(),
      )!;
      expect(sent.imageIfd.sub.containsKey('gps'), isFalse);
      expect(original.readAsBytesSync(), before);
    },
  );
}
