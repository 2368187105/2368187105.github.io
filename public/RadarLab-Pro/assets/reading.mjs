import {rememberReading} from './desk-history.mjs';
// Shared by all chapters. Without JavaScript the complete table of contents stays visible.
export function setupReading() {
  const toc = document.getElementById('lessonToc');
  const article = document.getElementById('lesson-content');
  if (!toc || !article) return;
  const toggle = document.getElementById('chapterToggle');
  const progress = document.getElementById('readingProgress');
  const narrow = matchMedia('(max-width: 900px)');
  const entries = [...toc.querySelectorAll('a[href^="#"]')].map((link, i) => {
    const section = document.getElementById(link.hash.slice(1));
    const label = link.textContent.trim().replace(/^\d{2}[\s.、]+/, '');
    const number = String(i + 1).padStart(2, '0');
    link.dataset.number = number;
    link.textContent = label;
    return {link, section, number, label};
  }).filter(item => item.section);
  if (!entries.length) return;

  let current, bookmark, dwell;
  // A jump back to the header to leave the lesson should not erase the reading position.
  function track(item) {
    clearTimeout(dwell);
    if (!bookmark || item.link.hash === location.hash) bookmark = item;
    else dwell = setTimeout(() => { bookmark = item; }, 1200);
  }
  function updateToggle() {
    toggle.textContent = toc.hidden ? '目录　' + current.number + '  ' + current.label : '收起本课目录';
    toggle.setAttribute('aria-expanded', String(!toc.hidden));
  }
  function setLayout() {
    toggle.hidden = !narrow.matches;
    toc.hidden = narrow.matches;
    updateToggle();
  }
  function update() {
    const rect = article.getBoundingClientRect();
    const ratio = (24 - rect.top) / Math.max(1, rect.height - innerHeight + 24);
    progress.value = Math.max(0, Math.min(100, ratio * 100));
    // Several short final sections can share the same scroll position.
    const item = ratio >= 1
      ? entries.find(e => e.link.hash === location.hash && e.section.getBoundingClientRect().top >= -1) || entries.at(-1)
      : entries.findLast(e => e.section.getBoundingClientRect().top <= 112) || entries[0];
    if (item === current) return;
    current?.link.removeAttribute('aria-current');
    current = item;
    track(item);
    current.link.setAttribute('aria-current', 'location');
    updateToggle();
    if (!narrow.matches) {
      const rail = toc.parentElement;
      const dy = item.link.getBoundingClientRect().top - rail.getBoundingClientRect().top;
      if (dy < 0 || dy + item.link.offsetHeight > rail.clientHeight)
        rail.scrollTop += dy - rail.clientHeight / 2;
    }
  }
  toggle.addEventListener('click', () => {
    toc.hidden = !toc.hidden;
    updateToggle();
    if (!toc.hidden) toc.scrollTop = current.link.offsetTop - toc.clientHeight / 2;
  });
  toc.addEventListener('click', event => {
    if (narrow.matches && event.target.closest('a') && !event.ctrlKey && !event.metaKey) {
      setLayout();
      if (!event.detail) toggle.focus({preventScroll:true});
    }
  });
  toc.addEventListener('keydown', e => {
    if (e.key === 'Escape' && narrow.matches) { setLayout(); toggle.focus(); }
  });
  narrow.addEventListener('change', setLayout);
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {pending = false; update();});
  }
  update();
  setLayout();
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('hashchange', () => {
    if (current.link.hash === location.hash) track(current);
    schedule();
  });
  window.addEventListener('pagehide', () => {
    clearTimeout(dwell);
    rememberReading(bookmark);
  });
  window.addEventListener('pageshow', e => { if (e.persisted) track(current); });
  window.addEventListener('resize', schedule);
  new ResizeObserver(schedule).observe(article);
}
