(async function () {
  const { $, el } = Hub;
  Hub.chrome();
  const session = await Hub.getSession();
  if (session) await Hub.checkAdmin();
  Hub.nav('projects', session, null); Hub.footer();
  let data = { projects: [] };
  try { data = await (await fetch('/projects.json', { cache: 'no-cache' })).json(); } catch {}
  try { const c = await (await fetch('/commands.json')).json(); if (c.total) $('sCmd').textContent = c.total; } catch {}
  $('sProj').textContent = (data.projects || []).filter((p) => p.status !== 'soon').length;
  document.querySelectorAll('.stat b').forEach((n) => Hub.countUp(n));

  const live = $('list'), soon = $('listSoon');
  let gi = 0;
  (data.projects || []).forEach((p) => {
    const isSoon = p.status === 'soon';
    const g = 'g' + ((gi++ % 4) + 1);
    const primary = (p.links || []).find((l) => l.primary) || (p.links || [])[0];
    const href = primary ? (primary.href === '@channel' ? (Hub.cfg.CHANNEL || '#') : primary.href) : null;
    const extCount = (p.links || []).length - 1;
    const sub = p.tag || p.desc || '';
    const row = el(href ? 'a' : 'div', {
      class: 'rowitem' + (isSoon ? ' soon' : ''),
      ...(href ? { href } : {})
    },
      el('div', { class: 'ric ' + g, text: p.icon || '✨' }),
      el('div', { class: 'rowtx' }, el('b', { text: p.name }), el('small', { text: sub })),
      isSoon ? el('span', { class: 'rbadge', text: 'SOON' }) : el('span', { class: 'rmeta' }, el('span', { class: 'rbadge live', text: 'LIVE' }), extCount > 0 ? el('span', { text: '+' + extCount }) : ''),
      href ? el('span', { class: 'rchev', text: '›' }) : ''
    );
    if (href && /^https?:/.test(href)) { row.target = '_blank'; row.rel = 'noopener'; }
    (isSoon ? soon : live).append(row);
  });
  if (soon.children.length > 1) soon.classList.remove('hide');
})();
