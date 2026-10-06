(() => {
  // This adapter only completes the sender's existing click-to-add gesture.
  // The provider still chooses the recipient, creates the field and saves it.
  if (location.protocol !== 'https:' || !/(^|\.)docusign\.(net|com)$/i.test(location.hostname)) return false;
  if (window.__notarioStandardFieldsTouch) return true;

  const paletteSelector = '[data-callout="send-fields"][aria-labelledby="standard-fields"]';
  const fieldSelector = 'button[data-id="tab-palette-item"]';
  const pageSelector = 'g[data-view-name="PageView"]';
  let selectedField = null;
  let touch = null;
  let duplicate = null;
  let dispatching = false;

  const element = (target) => target instanceof Element ? target : null;
  const fieldFor = (target) => {
    const field = element(target)?.closest(fieldSelector);
    return field && !field.disabled && field.closest(paletteSelector) ? field : null;
  };
  const blankPageFor = (target) => {
    const node = element(target);
    const page = node?.closest(pageSelector);
    // Field views are nested SVG groups. Never replace their move/edit gestures.
    return page && node.closest('g[data-view-name]') === page ? page : null;
  };
  const pendingIcon = () => Array.from(
    document.querySelectorAll('[click-to-add-floating-icon]'),
  ).find((icon) => {
    const style = getComputedStyle(icon);
    return style.display !== 'none' && style.visibility !== 'hidden' &&
      style.opacity !== '0' && icon.getClientRects().length > 0;
  });
  const clear = () => {
    selectedField = null;
    touch = null;
  };

  // Observe the provider's actual palette click; do not replace it with a
  // second button or synthesize a recipient/field selection. Capture observes
  // frameworks that stop bubbling; the provider's pending icon confirms later
  // that its own selection handler actually ran.
  window.addEventListener('click', (event) => {
    if (dispatching) return;
    selectedField = fieldFor(event.target);
    touch = null;
  }, true);
  window.addEventListener('change', clear, true);
  window.addEventListener('keydown', clear, true);
  window.addEventListener('touchcancel', clear, true);

  window.addEventListener('touchstart', (event) => {
    duplicate = null;
    touch = null;
    if (event.touches.length !== 1) return;
    const page = blankPageFor(event.target);
    if (!page) {
      // This includes the recipient picker, menus and Send. Native behavior stays.
      selectedField = null;
      return;
    }
    const icon = pendingIcon();
    if (!selectedField?.isConnected || !icon) return;
    const point = event.touches[0];
    touch = {
      page, icon, field: selectedField, id: point.identifier,
      x: point.clientX, y: point.clientY, at: Date.now(),
    };
  }, {capture: true, passive: true});

  window.addEventListener('touchmove', (event) => {
    if (!touch) return;
    const point = event.touches[0];
    if (event.touches.length !== 1 || point.identifier !== touch.id ||
        Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > 8) {
      touch = null;
    }
  }, {capture: true, passive: true});

  const mouse = (type, target, point, relatedTarget) => {
    const event = new MouseEvent(type, {
      bubbles: true, cancelable: true, view: window, button: 0, buttons: 0,
      clientX: point.clientX, clientY: point.clientY,
      screenX: point.screenX, screenY: point.screenY, relatedTarget,
    });
    // Preserve WebKit's native document coordinates, including viewport scroll.
    Object.defineProperties(event, {
      pageX: {value: point.pageX}, pageY: {value: point.pageY},
    });
    target.dispatchEvent(event);
  };

  window.addEventListener('touchend', (event) => {
    const current = touch;
    touch = null;
    if (!current || !event.cancelable || event.touches.length !== 0 ||
        event.changedTouches.length !== 1 || selectedField !== current.field ||
        !current.field.isConnected || !current.page.isConnected) return;
    const point = event.changedTouches[0];
    if (point.identifier !== current.id || Date.now() - current.at > 700 ||
        Math.hypot(point.clientX - current.x, point.clientY - current.y) > 8 ||
        blankPageFor(document.elementFromPoint(point.clientX, point.clientY)) !== current.page ||
        pendingIcon() !== current.icon) return;

    // The visible icon means this is still only a pending cursor. The provider
    // installs its commit (mouseup) handler INSIDE jQuery's mouseenter handler.
    // jQuery obtains mouseenter from mouseover. A mousedown before entering the
    // page cancels its pending field, so do not fabricate mousedown or click.
    event.preventDefault();
    event.stopImmediatePropagation();
    selectedField = null;
    duplicate = {page: current.page, x: point.clientX, y: point.clientY, until: Date.now() + 800};
    dispatching = true;
    try {
      mouse('mouseover', current.page, point, document.body);
      mouse('mousemove', current.page, point, null);
      mouse('mouseup', current.page, point, null);
    } finally {
      dispatching = false;
    }
  }, {capture: true, passive: false});

  // Some WebKit releases still emit compatibility mouse events after touchend.
  // Suppress only duplicates at this exact page/tap, never controls elsewhere.
  for (const type of ['mouseover', 'mousemove', 'mousedown', 'mouseup', 'click']) {
    window.addEventListener(type, (event) => {
      if (dispatching || !duplicate || Date.now() > duplicate.until ||
          element(event.target)?.closest(pageSelector) !== duplicate.page ||
          Math.hypot(event.clientX - duplicate.x, event.clientY - duplicate.y) > 2) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }
  window.__notarioStandardFieldsTouch = true;
  return true;
})();
