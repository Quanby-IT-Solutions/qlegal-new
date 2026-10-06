import 'package:flutter/material.dart';

/// Give the native editor all available space. WebKit owns pinch zoom, scrolling
/// and placement coordinates; no Flutter transform or overlay intercepts them.
class SessionPlotterWorkspace extends StatelessWidget {
  const SessionPlotterWorkspace({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => SizedBox.expand(child: child);
}
