const chordLabel = (() => {
  const name = document.querySelector('#chord-name');
  const output = document.querySelector('#chord-status');
  const toggle = document.querySelector('#chord-toggle');
  const interfaceToggle = document.querySelector('#interface-toggle');
  const restore = document.querySelector('#interface-restore');
  const main = document.querySelector('main');
  const chrome = [document.querySelector('header'), document.querySelector('footer')];
  const labels = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const qualities = [
    ['', [0, 4, 7]], ['m', [0, 3, 7]], ['dim', [0, 3, 6]], ['aug', [0, 4, 8]],
    ['sus2', [0, 2, 7]], ['sus4', [0, 5, 7]], ['5', [0, 7]],
    ['6', [0, 4, 7, 9]], ['m6', [0, 3, 7, 9]], ['7', [0, 4, 7, 10]],
    ['maj7', [0, 4, 7, 11]], ['m7', [0, 3, 7, 10]], ['m(maj7)', [0, 3, 7, 11]],
    ['m7♭5', [0, 3, 6, 10]], ['dim7', [0, 3, 6, 9]], ['7sus4', [0, 5, 7, 10]],
    ['add9', [0, 2, 4, 7]], ['m(add9)', [0, 2, 3, 7]], ['9', [0, 2, 4, 7, 10]],
    ['maj9', [0, 2, 4, 7, 11]], ['m9', [0, 2, 3, 7, 10]],
  ];
  let labelVisible = false;
  let interfaceVisible = true;
  let lastLabel = '';
  let currentElement;
  let pending;

  function identify(notes) {
    const ordered = [...new Set(notes)].sort((a, b) => a - b);
    const classes = [...new Set(ordered.map(pitch => pitch % 12))];
    const bass = classes[0];
    if (!classes.length) return '';
    for (const root of classes) {
      const intervals = new Set(classes.map(pitch => (pitch - root + 12) % 12));
      const quality = qualities.find(([, pattern]) =>
        pattern.length === classes.length && pattern.every(interval => intervals.has(interval)));
      if (quality) return labels[root] + quality[0] + (bass === root ? '' : '/' + labels[bass]);
    }
    return classes.map(pitch => labels[pitch]).join(' · ');
  }

  function show(nextLabel) {
    if (nextLabel === lastLabel) return;
    lastLabel = nextLabel;
    output.textContent = nextLabel;
    currentElement?.classList.remove('is-current');
    if (currentElement) {
      const outgoing = currentElement;
      setTimeout(() => outgoing.remove(), 340);
    }
    currentElement = undefined;
    if (!nextLabel) return;
    const incoming = document.createElement('span');
    const tokens = nextLabel.split(' · ');
    tokens.forEach((token, index) => {
      if (index) incoming.append(' · ');
      const root = token.match(/^[A-G][♭♯]?/)?.[0];
      const pitchClass = labels.indexOf(root);
      const colored = document.createElement('b');
      colored.textContent = token;
      if (pitchClass >= 0) colored.style.color = noteColors[pitchClass];
      incoming.append(colored);
    });
    name.append(incoming);
    currentElement = incoming;
    incoming.getBoundingClientRect();
    incoming.classList.add('is-current');
  }

  function toggleLabel() {
    labelVisible = !labelVisible;
    toggle.setAttribute('aria-pressed', String(labelVisible));
    name.classList.toggle('show-chords', labelVisible);
    output.hidden = !labelVisible;
  }

  function toggleInterface() {
    interfaceVisible = !interfaceVisible;
    for (const panel of chrome) panel.hidden = !interfaceVisible;
    interfaceToggle.setAttribute('aria-pressed', String(!interfaceVisible));
    restore.hidden = interfaceVisible;
    if (interfaceVisible) interfaceToggle.focus({ preventScroll: true });
  }

  toggle.onclick = toggleLabel;
  interfaceToggle.onclick = toggleInterface;
  restore.onclick = toggleInterface;
  main.addEventListener('click', event => {
    if (!interfaceVisible && event.target === main) toggleInterface();
  });
  document.addEventListener('keydown', event => {
    if (event.repeat || event.altKey || event.metaKey || event.ctrlKey ||
        event.target.closest('input, select, textarea, [contenteditable]')) return;
    const key = event.key.toLowerCase();
    if (key === 'c') toggleLabel();
    if (key === 'u') toggleInterface();
  });

  return {
    update(held, sustained) {
      clearTimeout(pending);
      const notes = [...held, ...sustained].map(key => key % 128);
      pending = setTimeout(() => show(identify(notes)), notes.length ? 70 : 115);
    }
  };
})();
