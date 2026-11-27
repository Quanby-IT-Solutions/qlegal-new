const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');

const script = readFileSync(join(__dirname, '../../assets/webview/docusign_standard_fields_touch.js'), 'utf8');
// A DOM contract fixture, not a claim of DocuSign end-to-end verification.
// Its click-to-add follows the inspected provider sequence: sidebar click arms;
// PageView mouseenter (via jQuery mouseover) installs mouseup; that mouseup commits.
const html = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}button,select{height:38px}svg{width:390px;height:650px;display:block}
[click-to-add-floating-icon]{position:fixed;left:1px;top:1px;width:24px;height:24px;display:none;pointer-events:none}</style>
<select id="recipient"><option value="principal">Principal</option><option value="notary">Notary</option></select>
<button id="send">Send</button><button id="menu">Menu</button>
<div data-callout="send-fields" aria-labelledby="standard-fields">
 <button id="signature" data-id="tab-palette-item" data-qa="signHere">Signature</button>
 <button id="initial" data-id="tab-palette-item" data-qa="initialHere">Initial</button>
</div>
<div click-to-add-floating-icon>cursor</div>
<svg><g data-view-name="PageView"><rect id="paper" width="390" height="650" fill="white"/></g></svg>
<script>
window.fixture = {fields:[], events:[], touches:0, sends:0, menus:0, pending:false, enters:0};
const state = window.fixture;
const page = document.querySelector('g[data-view-name="PageView"]');
const icon = document.querySelector('[click-to-add-floating-icon]');
let entered = false;
const stop = () => { state.pending = false; entered = false; icon.style.display = 'none'; page.removeEventListener('mouseup', commit); };
const commit = (event) => {
  if (!state.pending || !entered) return;
  state.fields.push({recipient:document.querySelector('#recipient').value, type:state.type, x:event.pageX, y:event.pageY});
  const field = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  field.setAttribute('data-view-name', 'SignatureTabView');
  field.setAttribute('id', 'saved-' + state.fields.length);
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  rect.setAttribute('x', event.clientX); rect.setAttribute('y', event.clientY - page.getBoundingClientRect().top);
  rect.setAttribute('width', '40'); rect.setAttribute('height', '24'); rect.setAttribute('fill', 'cyan');
  field.appendChild(rect); page.appendChild(field); stop();
};
document.querySelectorAll('[data-id="tab-palette-item"]').forEach(button => button.addEventListener('click', () => {
  stop(); state.pending = true; state.type = button.dataset.qa; icon.style.display = 'block';
}));
page.addEventListener('mouseover', event => {
  if (!state.pending || (event.relatedTarget && page.contains(event.relatedTarget))) return;
  state.enters++; entered = true; icon.style.display = 'none'; page.addEventListener('mouseup', commit);
});
for (const type of ['mouseover','mousemove','mousedown','mouseup','click']) {
  page.addEventListener(type, event => state.events.push(event.type));
}
window.addEventListener('mousedown', () => { if(state.pending && !entered) stop(); });
page.addEventListener('touchend', () => state.touches++);
document.querySelector('#recipient').addEventListener('change', stop);
document.querySelector('#send').addEventListener('click', () => {state.sends++; stop();});
document.querySelector('#menu').addEventListener('click', () => {state.menus++; stop();});
</script>`;

function setup(t, host = 'demo.docusign.net') {
  const dom = new JSDOM(html, {url:`https://${host}/sender/editor`, runScripts:'dangerously', pretendToBeVisual:true});
  t.after(() => dom.window.close());
  const window = dom.window;
  const document = window.document;
  const paper = document.querySelector('#paper');
  const icon = document.querySelector('[click-to-add-floating-icon]');
  icon.getClientRects = () => [{x:1,y:1,width:24,height:24}];
  document.elementFromPoint = () => paper;
  const enabled = window.eval(script);
  const click = selector => document.querySelector(selector).dispatchEvent(new window.MouseEvent('click', {bubbles:true, cancelable:true}));
  const recipient = value => {
    document.querySelector('#recipient').value = value;
    document.querySelector('#recipient').dispatchEvent(new window.Event('change', {bubbles:true}));
  };
  const touchEvent = (type, targetSelector, points, ended = [], cancelable = true) => {
    const target = document.querySelector(targetSelector);
    const make = (point, index) => ({
      identifier:point.id ?? index + 1, target,
      clientX:point.x, clientY:point.y, pageX:point.x + window.scrollX,
      pageY:point.y + window.scrollY, screenX:point.x, screenY:point.y,
    });
    const event = new window.Event(type, {bubbles:true, cancelable});
    Object.defineProperties(event, {
      touches:{value:points.map(make)}, targetTouches:{value:points.map(make)},
      changedTouches:{value:(ended.length ? ended : points).map(make)},
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const tap = (x=140,y=260) => {
    touchEvent('touchstart','#paper',[{x,y}]);
    return touchEvent('touchend','#paper',[],[{x,y}]);
  };
  const mouse = (type,x=140,y=260) => paper.dispatchEvent(new window.MouseEvent(type, {bubbles:true,cancelable:true,clientX:x,clientY:y}));
  return {window, document, enabled, click, recipient, touchEvent, tap, mouse, state:window.fixture};
}

// Convert cross-realm fixture values for strict comparison.
const plain = value => JSON.parse(JSON.stringify(value));

test('native sidebar selections commit once for each recipient and survive switching', t => {
  const {document, enabled, click, recipient, tap, mouse, state} = setup(t);
  assert.equal(enabled, true);
  click('#signature');
  assert.equal(tap(), true);
  assert.deepEqual(plain(state.fields), [{recipient:'principal', type:'signHere', x:140, y:260}]);
  assert.deepEqual(plain(state.events), ['mouseover','mousemove','mouseup']);
  assert.equal(state.enters, 1);
  // Compatibility events following the handled tap cannot add a second field.
  for(const type of ['mouseover','mousemove','mousedown','mouseup','click']) mouse(type);
  assert.equal(state.fields.length, 1);
  recipient('notary');
  click('#initial');
  tap(220,400);
  recipient('principal');
  assert.deepEqual(plain(state.fields), [
    {recipient:'principal', type:'signHere', x:140, y:260},
    {recipient:'notary', type:'initialHere', x:220, y:400},
  ]);
  assert.equal(document.querySelectorAll('g[data-view-name="SignatureTabView"]').length, 2);
});

test('scroll, pinch, existing fields and recipient controls keep native touch behavior', t => {
  const {click, recipient, touchEvent, tap, state} = setup(t);
  click('#signature');
  touchEvent('touchstart','#paper',[{x:140,y:260}]);
  touchEvent('touchmove','#paper',[{x:140,y:300}]);
  assert.equal(touchEvent('touchend','#paper',[],[{x:140,y:300}]), false);
  touchEvent('touchstart','#paper',[{x:140,y:260}]);
  touchEvent('touchstart','#paper',[{x:140,y:260},{x:220,y:300}]);
  touchEvent('touchend','#paper',[{x:140,y:260}],[{x:220,y:300,id:2}]);
  assert.equal(touchEvent('touchend','#paper',[],[{x:140,y:260}]), false);
  assert.equal(state.fields.length, 0);
  tap();
  click('#signature');
  touchEvent('touchstart','#saved-1 rect',[{x:150,y:270}]);
  assert.equal(touchEvent('touchend','#saved-1 rect',[],[{x:150,y:270}]), false);
  assert.equal(state.fields.length, 1);
  click('#signature');
  recipient('notary');
  assert.equal(tap(220,400), false);
  click('#menu');
  click('#send');
  assert.deepEqual([state.menus, state.sends], [1,1]);
});

test('adapter requires the verified host, standard palette and pending provider cursor', t => {
  const fake = setup(t, 'docusign.net.example.test');
  assert.equal(fake.enabled, false);
  assert.equal(fake.window.__notarioStandardFieldsTouch, undefined);
  const {click, tap, document, state} = setup(t);
  assert.equal(tap(), false);
  click('#signature');
  document.querySelector('[click-to-add-floating-icon]').style.display = 'none';
  assert.equal(tap(), false);
  document.querySelector('[data-callout]').removeAttribute('aria-labelledby');
  click('#signature');
  assert.equal(tap(), false);
  assert.equal(state.fields.length, 0);
});

test('repeated installation and page entry already handled by provider do not duplicate fields', t => {
  const {window, click, touchEvent, mouse, state} = setup(t);
  assert.equal(window.eval(script), true);
  click('#signature');
  touchEvent('touchstart','#paper',[{x:140,y:260}]);
  // If native WebKit entered the page, the provider already owns placement.
  mouse('mouseover');
  assert.equal(touchEvent('touchend','#paper',[],[{x:140,y:260}]), false);
  mouse('mouseup');
  assert.equal(state.fields.length, 1);
  assert.equal(state.enters, 1);
});

test('placement retains native document coordinates when the viewport is scrolled', t => {
  const {window, click, tap, state} = setup(t);
  Object.defineProperties(window, {scrollX:{value:40}, scrollY:{value:150}});
  click('#signature');
  tap();
  assert.deepEqual(plain(state.fields), [{recipient:'principal',type:'signHere',x:180,y:410}]);
});

test('non-cancelable touch completions stay native instead of duplicating placement', t => {
  const {click, touchEvent, state} = setup(t);
  click('#signature');
  touchEvent('touchstart','#paper',[{x:140,y:260}]);
  assert.equal(touchEvent('touchend','#paper',[],[{x:140,y:260}],false), false);
  assert.equal(state.fields.length, 0);
  assert.equal(state.events.length, 0);
  assert.equal(state.touches, 1);
});

test('provider sidebar handlers may stop bubbling without losing native selection', t => {
  const {document, click, tap, state} = setup(t);
  document.querySelector('#signature').addEventListener('click', event => event.stopPropagation());
  click('#signature');
  assert.equal(state.pending, true, 'The provider still receives its palette click');
  assert.equal(tap(), true);
  assert.deepEqual(plain(state.fields), [{recipient:'principal',type:'signHere',x:140,y:260}]);
});
