/* Arcade hub: shows the combined coin total across every game and the premium-claim panel once
   the goal is hit. Games themselves live on their own pages; this just reads the same
   profiles.settings.games pool they write to. No pairing/key logic here either. */
(async function () {
  const { $, el, toast } = Hub;
  Hub.chrome();
  const session = await Hub.requireAuth(); if (!session) return;
  const user = session.user;
  const profile = await Hub.loadProfile(user);
  const gs = () => (profile.settings = profile.settings || {}, profile.settings.games = profile.settings.games || { coins: 0, cleared: [], deaths: 0, dashBest: 0 });
  Hub.applyPrefs(profile.settings); Hub.nav('games', session, profile); Hub.footer();

  const GOAL = 500;
  const coins = gs().coins || 0;
  $('hudCoins').textContent = String(coins);
  $('hudGoal').textContent = String(GOAL);
  $('hudPct').textContent = Math.min(100, Math.round((coins / GOAL) * 100)) + '%';
  $('meter').style.width = Math.min(100, (coins / GOAL) * 100) + '%';
  document.querySelectorAll('.stat b').forEach((n) => Hub.countUp(n));

  if (coins >= GOAL) {
    $('claimCard').classList.remove('hide');
    const code = (user.id || 'guest').slice(0, 6).toUpperCase() + '-' + coins + '-' + (Date.now() % 100000).toString(36).toUpperCase();
    $('claimCode').textContent = 'Claim code: ' + code;
    $('copyClaim').onclick = async () => { try { await navigator.clipboard.writeText($('claimCode').textContent); toast('Copied ✓'); } catch { toast('Could not copy', 'err'); } };
  }

  const GAMES = [
    { id: 'trials', g: 'g1', icon: '💀', name: 'Void Trials', tag: 'TRAP PLATFORMER', desc: 'Floors lie. Clear 5 short, cruel trials — jump timing, fake ground, reverse controls, near-total darkness, a rising void.', href: '/games' },
    { id: 'dash', g: 'g2', icon: '🏃', name: 'Void Dash', tag: 'ENDLESS RUNNER', desc: 'Three lanes, no brakes. Jump, duck, swerve walls, grab coins — speed ramps up until you slip.', href: '/dash' },
    { id: 'soon', g: 'g3', icon: '✨', name: 'More on the way', tag: 'COMING SOON', desc: 'More trials and a couple of new game types are in the works — same coin pool, same premium goal.', href: null }
  ];
  const box = $('gameList');
  GAMES.forEach((g) => {
    const links = el('div', { class: 'links' }, g.href ? el('a', { class: 'pri ' + g.g, href: g.href, text: '▶ Play' }) : '');
    box.append(el('div', { class: 'card pcard' + (g.href ? '' : ' soon') },
      el('div', { class: 'top' }, el('div', { class: 'big ' + g.g, text: g.icon }), el('div', {}, el('h3', { text: g.name }), el('div', { class: 'tg', text: g.tag }))),
      el('p', { class: 'hint', text: g.desc }), links));
  });
})();
