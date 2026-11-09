import 'dart:typed_data';

import 'package:image/image.dart' as img;

/// [jpeg] with its GPS block removed, or null when there is nothing to remove or the file
/// cannot be read as a JPEG with EXIF (MQA-13 AC).
///
/// **Only the location goes.** iOS attaches where a photo was taken unless the user turns
/// it off in the picker ("Location Is Included"), and a payment receipt or a document photo
/// has no use for it. Dropping every tag would also drop the orientation, and a phone photo
/// of a page that loses its orientation arrives sideways. The EXIF segment is rewritten in
/// place; the image data is copied, never re-encoded, so the page stays as sharp as taken.
Uint8List? jpegWithoutLocation(Uint8List jpeg) {
  final img.ExifData? exif;
  try {
    exif = img.decodeJpgExif(jpeg);
  } on Object {
    return null;
  }
  if (exif == null || !exif.imageIfd.sub.containsKey('gps')) return null;
  exif.imageIfd.sub.directories.remove('gps');
  try {
    return img.injectJpgExif(jpeg, exif);
  } on Object {
    return null;
  }
}
