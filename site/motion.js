// The same movement on every release page. Words and pictures are in the page already: this only brings them in, and
// does nothing where the reader has asked for less motion or a script did not load.
const root = getComputedStyle(document.documentElement);
const seconds = (token, or) => {
  const v = root.getPropertyValue(token).trim();
  return parseFloat(v) * (v.endsWith('ms') ? 0.001 : 1) || or;
};

if (window.gsap && window.ScrollTrigger && window.SplitText) {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    gsap.to('.progress', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });

    const title = document.querySelector('h1.split');
    if (title) {
      const { chars } = new SplitText(title, { type: 'words,chars' });
      gsap.from(chars, { yPercent: 70, rotateX: -80, opacity: 0, stagger: 0.04, duration: 0.8, ease: 'back.out(1.6)' });
      gsap.from('.hero > :not(h1)', { y: 24, opacity: 0, stagger: 0.09, duration: 0.6, delay: 0.25, ease: 'power3.out' });
    }

    // The hero picture starts leaning back and stands up from the first scroll. On a phone it starts bigger than the
    // screen and shrinks to fit, and has finished by the time its top is half way up.
    const tilt = document.querySelector('.tilt');
    if (tilt) {
      const phone = matchMedia('(max-width: 800px)').matches;
      gsap.fromTo(tilt, { rotateX: 28, z: -77, scale: phone ? 1.12 : 0.9, opacity: 0.9, filter: 'blur(1px)' }, {
        rotateX: 0, z: 0, scale: 1, opacity: 1, filter: 'blur(0px)', ease: 'none',
        scrollTrigger: { trigger: '.stage', start: 0, end: phone ? 'top 45%' : 'center center', scrub: 0.3, invalidateOnRefresh: true },
      });
    }

    // Headings arrive word by word.
    for (const h of document.querySelectorAll('h2.split')) {
      const { words } = new SplitText(h, { type: 'words', mask: 'words' });
      gsap.from(words, { yPercent: 110, stagger: 0.06, duration: 0.7, ease: 'power4.out', scrollTrigger: { trigger: h, start: 'top 88%' } });
    }
    // Cards rise one after another.
    // The depth of a 3D entrance is set beforehand, never tweened: animated from zero it grows as the card arrives and
    // snaps away on the last frame.
    for (const list of document.querySelectorAll('.cards')) {
      gsap.set(list.children, { transformPerspective: 900 });
      gsap.from(list.children, { y: 70, opacity: 0, rotateX: -18, stagger: 0.09, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: list, start: 'top 85%' } });
    }
    // A long line lights up as it is read, which asks for the next one.
    for (const p of document.querySelectorAll('.lit')) {
      const { words } = new SplitText(p, { type: 'words' });
      gsap.fromTo(words, { opacity: 0.18 }, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: p, start: 'top 85%', end: 'bottom 55%', scrub: true } });
    }
    // The same light-as-you-read for the words on the "What you can do" and "Made for" cards.
    for (const item of document.querySelectorAll('.reveal > li')) {
      const { words } = new SplitText(item.querySelectorAll('h3, p'), { type: 'words' });
      gsap.fromTo(words, { opacity: 0.18 }, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: item, start: 'top 85%', end: 'top 45%', scrub: true } });
    }
    for (const row of document.querySelectorAll('.feature')) {
      const [words, picture] = [row.querySelector(':scope > div'), row.querySelector('.window')];
      // Words and picture both follow the scroll, from the moment they come into view.
      gsap.from(words.children, { y: 36, opacity: 0, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: words, start: 'top 98%', end: 'top 60%', scrub: 0.5 } });
      gsap.set(picture, { transformPerspective: 1100 });
      gsap.from(picture, { z: -220, rotateY: 18, opacity: 0, ease: 'none', scrollTrigger: { trigger: picture, start: 'top bottom', end: 'top 35%', scrub: 0.5 } });
    }
  });
  // Pictures and fonts that arrive late move everything below them.
  addEventListener('load', () => ScrollTrigger.refresh());
}

// A download also opens the steps for allowing that system's installer. The download itself carries on.
for (const link of document.querySelectorAll('[data-install]')) {
  link.addEventListener('click', () => document.getElementById(`guide-${link.dataset.install}`)?.showModal());
}

// A Changelog button opens its bottom sheet. A press beside the card closes it, as the Close pill and Escape do.
for (const button of document.querySelectorAll('[data-log]')) {
  button.addEventListener('click', () => document.getElementById(`log-${button.dataset.log}`)?.showModal());
}
for (const dialog of document.querySelectorAll('dialog.changes')) {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.matches('.changes-scrim, .changes-panel, .changes-panel form')) dialog.close();
  });
  // One fold open at a time (the shared name does it; this also covers a browser that does not know it), and the open
  // one wears Camo's accent.
  const folds = dialog.querySelectorAll('details');
  for (const fold of folds) {
    fold.addEventListener('toggle', () => {
      fold.classList.toggle('accordion-open-glass', fold.open);
      if (!fold.open) return;
      for (const other of folds) if (other !== fold) other.open = false;
      // A long fold closing above would carry this one out of sight.
      fold.querySelector('summary').scrollIntoView({ block: 'nearest' });
    });
  }
}

// A film plays only while it can be seen, and stays on its still where less motion is asked for.
const films = document.querySelectorAll('video.film');
if (films.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const watch = new IntersectionObserver((seen) => {
    for (const { target, isIntersecting } of seen) if (isIntersecting) target.play().catch(() => {}); else target.pause();
  });
  films.forEach((film) => watch.observe(film));
}

// Camo's card hover (its classes are CSS only): a light under the pointer, a slight tilt towards it, one sweep.
for (const card of document.querySelectorAll('.card-fx')) {
  const band = card.querySelector('.light-sweep');
  const s = { rx: 0, ry: 0, glow: 0, toX: 0, toY: 0, over: false, frame: 0, sweep: null };
  const step = () => {
    const goal = s.over ? [s.toX, s.toY, 1] : [0, 0, 0];
    s.rx += (goal[0] - s.rx) * 0.2;
    s.ry += (goal[1] - s.ry) * 0.2;
    s.glow += (goal[2] - s.glow) * 0.2;
    card.style.setProperty('--fx-rx', `${s.rx}deg`);
    card.style.setProperty('--fx-ry', `${s.ry}deg`);
    card.style.setProperty('--fx-glow', s.glow);
    if (Math.abs(goal[0] - s.rx) + Math.abs(goal[1] - s.ry) + Math.abs(goal[2] - s.glow) > 0.01) s.frame = requestAnimationFrame(step);
    else {
      s.frame = 0;
      if (!s.over) card.removeAttribute('data-fx-settling');
    }
  };
  const run = () => { s.frame ||= requestAnimationFrame(step); };
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const box = card.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    Object.assign(s, { over: true, toX: (0.5 - y) * 6, toY: (x - 0.5) * 6 });
    card.style.setProperty('--fx-x', `${x * 100}%`);
    card.style.setProperty('--fx-y', `${y * 100}%`);
    card.setAttribute('data-fx-live', '');
    card.removeAttribute('data-fx-settling');
    run();
    if (!s.sweep && band && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      s.sweep = band.animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(200%)' }], { duration: seconds('--motion-duration-light-sweep-pass', 0.7) * 1000, easing: 'ease-in-out' });
    }
  });
  card.addEventListener('pointerleave', () => {
    s.over = false;
    s.sweep?.cancel();
    s.sweep = null;
    card.removeAttribute('data-fx-live');
    card.setAttribute('data-fx-settling', '');
    run();
  });
}
