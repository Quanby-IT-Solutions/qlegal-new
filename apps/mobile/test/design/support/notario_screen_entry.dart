import 'package:flutter/widgets.dart';

class NotarioScreenEntry {
  const NotarioScreenEntry({
    required this.routeName,
    required this.fileName,
    required this.builder,
  });

  final String routeName;
  final String fileName;
  final WidgetBuilder builder;
}
