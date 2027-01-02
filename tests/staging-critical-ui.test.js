const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const publicDir = path.resolve(__dirname, '../public');
const appOrigin = 'https://singbarkada.online';
const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
const tags = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script\b([^>]*)>/gi)];
const assets = tags.flatMap(([, attrs]) => {
  const match = attrs.match(/\ssrc\s*=\s*(["'])([^"']+)\1/i);
  return match ? [new URL(match[2], appOrigin)] : [];
});
const mounted = name => assets.filter(url => url.origin === appOrigin && url.pathname === `/${name}`);
const read = name => fs.readFileSync(path.join(publicDir, name), 'utf8');

test('active Stage layout and fullscreen scripts are mounted exactly once and parse', () => {
  for (const name of ['party-stage-repair.js', 'stage-frame-fullscreen.js']) {
    assert.equal(mounted(name).length, 1, `${name} must be mounted exactly once`);
    assert.doesNotThrow(() => new vm.Script(read(name), { filename: name }));
  }
  const [fullscreen] = mounted('stage-frame-fullscreen.js');
  assert.ok(Number(fullscreen.searchParams.get('v')) >= 2, 'Use the refreshed fullscreen asset');
});

test('retired Moments and Stage bundle is not loaded', () => {
  assert.equal(mounted('staging-critical-ui.js').length, 0);
});

test('homepage polish is mounted with crawlable karaoke content and no Moments UI', () => {
  const polishCss = read('home-polish.css');
  assert.equal(mounted('home-polish.js').length, 1);
  assert.match(html, /href="\/home-polish\.css\?v=\d+"/);
  assert.match(html, /Sing in your browser/);
  assert.match(html, /Use your phone as a remote/);
  assert.match(html, /Shared Song Queue/);
  assert.equal((html.match(/class="sb-home-feature"/g) || []).length, 3);
  assert.equal((html.match(/class="sb-feature-dot"/g) || []).length, 3);
  assert.equal((html.match(/<svg viewBox="0 0 48 48"/g) || []).length, 3);
  assert.match(html, /aria-roledescription="carousel"/);
  assert.match(polishCss, /flex: 0 0 100%/);
  assert.match(polishCss, /transition: transform \.42s/);
  assert.match(polishCss, /prefers-reduced-motion: reduce/);
  assert.match(html, /<title>Free Online Karaoke Rooms with Friends \| SingBarkada<\/title>/);
  assert.doesNotMatch(html, /id="nav-moments"|id="moments-page"|id="m-file"|goHome\(['"]moments/);
  assert.doesNotMatch(read('home.js'), /\/api\/moments|m-preview|moments-page/);
});

test('feature carousel supports autoplay, controls, swipe, and pauses for interaction', () => {
  const handlers = new Map();
  const documentHandlers = new Map();
  const dots = Array.from({ length: 3 }, () => ({
    attrs: {},
    listeners: {},
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(name, fn) { this.listeners[name] = fn; },
  }));
  const slides = Array.from({ length: 3 }, () => ({
    attrs: {},
    setAttribute(name, value) { this.attrs[name] = value; },
  }));
  const track = { children: slides, style: {} };
  const viewport = { listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } };
  const control = () => ({
    listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
  });
  const previous = control();
  const next = control();
  const carousel = {
    listeners: {},
    querySelector(selector) {
      return {
        '.sb-home-features': track,
        '.sb-feature-viewport': viewport,
        '.sb-feature-prev': previous,
        '.sb-feature-next': next,
      }[selector];
    },
    querySelectorAll: () => dots,
    addEventListener(name, fn) { this.listeners[name] = fn; },
    contains: target => target === carousel,
  };
  const document = {
    hidden: false,
    querySelector(selector) {
      if (selector === '#home .sb-feature-carousel') return carousel;
      return null;
    },
    addEventListener(name, fn) { documentHandlers.set(name, fn); },
  };
  let interval;
  vm.runInNewContext(read('home-polish.js'), {
    document,
    window: {},
    MutationObserver: class { observe() {} },
    setInterval(fn, delay) {
      assert.equal(delay, 5000);
      interval = fn;
    },
  }, { filename: 'home-polish.js' });

  assert.equal(track.style.transform, 'translate3d(-0%, 0, 0)');
  next.listeners.click();
  assert.equal(track.style.transform, 'translate3d(-100%, 0, 0)');
  assert.equal(dots[1].attrs['aria-current'], 'true');
  previous.listeners.click();
  assert.equal(dots[0].attrs['aria-current'], 'true');
  dots[2].listeners.click();
  assert.equal(slides[2].attrs['aria-hidden'], 'false');
  viewport.listeners.pointerdown({ pointerType: 'touch', clientX: 180 });
  viewport.listeners.pointerup({ clientX: 120 });
  assert.equal(dots[0].attrs['aria-current'], 'true');

  interval();
  assert.equal(dots[1].attrs['aria-current'], 'true');
  carousel.listeners.pointerenter();
  interval();
  assert.equal(dots[1].attrs['aria-current'], 'true');
  carousel.listeners.pointerleave();
  document.hidden = true;
  documentHandlers.get('visibilitychange')();
  interval();
  assert.equal(dots[1].attrs['aria-current'], 'true');
});

test('homepage polish renders actual YouTube thumbnails for ranked songs', () => {
  const listeners = new Map();
  const emitted = [];
  const list = { children: [] };
  for (let index = 0; index < 6; index++) {
    const classes = new Set();
    const item = {
      tagName: 'LI',
      textContent: `Song ${index + 1}`,
      dataset: {},
      querySelector() { return this.name || null; },
      replaceChildren(...nodes) {
        this.nodes = nodes;
        this.name = nodes.find(node => node.className === 'sb-song-name') || null;
        this.textContent = this.name?.textContent || '';
      },
      classList: {
        contains: name => classes.has(name),
        add: name => classes.add(name),
      },
    };
    list.children.push(item);
  }
  const document = {
    querySelector(selector) {
      return selector === '#home #home-top' ? list : null;
    },
    createElement(tagName) {
      const classes = new Set();
      return {
        tagName: tagName.toUpperCase(),
        dataset: {},
        children: [],
        classList: {
          contains: name => classes.has(name),
          add: name => classes.add(name),
        },
        setAttribute() {},
        addEventListener() {},
        append(...nodes) { this.children.push(...nodes); },
      };
    },
  };
  const socket = {
    connected: true,
    on(name, handler) { listeners.set(name, handler); },
    emit(name) { emitted.push(name); },
  };
  vm.runInNewContext(read('home-polish.js'), {
    document,
    window: { __sbSocket: socket },
    MutationObserver: class { observe() {} },
  }, { filename: 'home-polish.js' });

  assert.deepEqual(emitted, ['stats:get']);
  listeners.get('stats:update')({
    topSongs: Array.from({ length: 6 }, (_, index) => ({
      title: `Song ${index + 1}`,
      youtubeId: `video${String(index).padStart(6, '0')}`,
    })),
  });
  assert.equal(list.children.length, 6);
  for (const [index, item] of list.children.entries()) {
    const image = item.nodes[0].children[0];
    assert.equal(image.src, `https://i.ytimg.com/vi/video${String(index).padStart(6, '0')}/mqdefault.jpg`);
  }
});

test('homepage start and home navigation still switch between Stage and Home', async () => {
  const classes = new Set();
  const body = {
    classList: {
      add: name => classes.add(name),
      toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
    },
  };
  const drawer = {
    classList: { contains: () => true },
    querySelectorAll: () => [{ nextElementSibling: null }],
    insertBefore() {},
  };
  const start = {};
  const elements = new Map([
    ['nav-drawer', drawer],
    ['start-singing', start],
    ['home-top', { replaceChildren() {}, appendChild() {} }],
    ['home-top-box', { hidden: false }],
    ['home-slides', { firstElementChild: { src: '' } }],
  ]);
  const document = {
    body,
    hidden: false,
    getElementById: id => elements.get(id) || null,
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const window = {
    addEventListener() {},
    navigateTo() {},
    scrollTo() {},
    toggleDrawer() {},
  };
  vm.runInNewContext(read('home.js'), {
    document,
    window,
    location: { search: '', hash: '' },
    fetch: async () => ({ json: async () => ({ top: [], slides: [] }) }),
    setInterval() {},
  }, { filename: 'home.js' });

  assert.equal(classes.has('on-home'), true);
  start.onclick();
  assert.equal(classes.has('on-home'), false);
  window.goHome();
  assert.equal(classes.has('on-home'), true);
  await new Promise(resolve => setImmediate(resolve));
});

test('the Stage requests fullscreen with no song, mirrors its ticker, and cleans up on browser exit', async () => {
  const elements = new Map();
  const handlers = new Map();
  const tickerRefresh = [];
  class Element {
    constructor(id) {
      this.id = id;
      this.dataset = {};
      this.attrs = new Map();
      this.listeners = new Map();
      this.textContent = '';
      this.childNodes = [];
      const classes = new Set();
      this.classList = {
        contains: key => classes.has(key),
        add: key => classes.add(key),
        remove: (...keys) => keys.forEach(key => classes.delete(key)),
        toggle: (key, enabled) => enabled ? classes.add(key) : classes.delete(key),
      };
    }
    append(...nodes) {
      for (const node of nodes) {
        node.parentNode = this;
        if (node.id) elements.set(node.id, node);
      }
    }
    before(node) { node.parentNode = this.parentNode; }
    after(node) { node.parentNode = this.parentNode; }
    setAttribute(key, value) { this.attrs.set(key, value); }
    removeAttribute(key) { this.attrs.delete(key); }
    addEventListener(key, fn, options) { this.listeners.set(key, { fn, options }); }
    focus() { this.focused = true; }
  }
  const body = new Element();
  for (const id of ['stage', 'fs-btn', 'stage-mini-qr-btn', 'large-qr-modal', 'host-status-ticker', 'yt-player-container', 'party-welcome-art']) body.append(new Element(id));
  const stage = elements.get('stage');
  const button = elements.get('fs-btn');
  const modal = elements.get('large-qr-modal');
  const source = elements.get('host-status-ticker');
  source.childNodes.push({ nodeType: 3, textContent: 'Host Device Idle' });
  modal.classList.add('hidden');
  button.setAttribute('onclick', 'legacyFullscreen()');
  const document = {
    getElementById: id => elements.get(id) || null,
    createElement: () => new Element(),
    createComment: () => new Element(),
    body, head: new Element(), fullscreenElement: null,
    addEventListener: (key, fn) => handlers.set(key, fn),
  };
  let requests = 0;
  const orientations = [];
  stage.requestFullscreen = async () => {
    requests++;
    document.fullscreenElement = stage;
    handlers.get('fullscreenchange')();
  };
  const context = {
    document, currentTrackId: null,
    screen: { orientation: { lock: async mode => orientations.push(mode), unlock: () => orientations.push('unlocked') } },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(node) { if (node === source) tickerRefresh.push(this.fn); }
    },
  };
  context.window = context;
  context.addEventListener = () => {};
  vm.runInNewContext(read('stage-frame-fullscreen.js'), context, { filename: 'stage-frame-fullscreen.js' });
  const click = button.listeners.get('click');
  assert.equal(click?.options.capture, true);
  assert.equal(button.attrs.has('onclick'), false);
  let stopped = false;
  click.fn({ preventDefault() {}, stopImmediatePropagation() { stopped = true; } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests, 1);
  assert.equal(stopped, true);
  assert.equal(document.fullscreenElement, stage);
  assert.deepEqual(orientations, ['landscape']);
  const exit = elements.get('sb-frame-exit');
  const footer = elements.get('sb-frame-ticker');
  assert.equal(exit.hidden, false);
  assert.equal(footer.hidden, false);
  assert.equal(footer.textContent, 'Host Device Idle');
  assert.equal(modal.parentNode, stage);
  assert.equal(tickerRefresh.length, 1);
  for (const title of ['Current Song: Test One', 'Next Song: Test Two']) {
    source.childNodes[0].textContent = title;
    tickerRefresh[0]();
    assert.equal(footer.textContent, title);
  }
  body.classList.add('stage-fullscreen');
  document.fullscreenElement = null;
  handlers.get('fullscreenchange')();
  assert.equal(stage.classList.contains('sb-frame-fullscreen'), false);
  assert.equal(body.classList.contains('stage-fullscreen'), false);
  assert.equal(exit.hidden, true);
  assert.equal(footer.hidden, true);
  assert.equal(modal.parentNode, body);
  assert.equal(button.focused, true);
  assert.deepEqual(orientations, ['landscape', 'unlocked']);
});
