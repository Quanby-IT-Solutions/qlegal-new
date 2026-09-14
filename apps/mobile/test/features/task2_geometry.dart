import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const Size task2ReferenceSurface = Size(390, 844);

void expectInsideTask2Surface(Rect rect) {
  expect(rect.left, greaterThanOrEqualTo(0));
  expect(rect.top, greaterThanOrEqualTo(0));
  expect(rect.right, lessThanOrEqualTo(task2ReferenceSurface.width));
  expect(rect.bottom, lessThanOrEqualTo(task2ReferenceSurface.height));
}

void expectVerticallySeparated(Rect upper, Rect lower) {
  expect(upper.bottom, lessThanOrEqualTo(lower.top));
}
