/* Void Dash — an original 3-lane endless dodge/runner (same genre as the well-known mobile "runner"
   games, built from scratch with our own code, characters and names — no third-party IP involved).
   Shares the same coin pool as Void Trials (profiles.settings.games.coins) so either game — or both —
   can get you to the premium claim threshold. Pure front-end; never touches pairing/keys. */
(async function () {
  const { $, toast } = Hub;
  Hub.chrome();
  const session = await Hub.requireAuth(); if (!session) return;
  const user = session.user;
  let profile = await Hub.loadProfile(user);
  const gs = () => (profile.settings = profile.settings || {}, profile.settings.games = profile.settings.games || { coins: 0, cleared: [], deaths: 0, dashBest: 0 });
  Hub.applyPrefs(profile.settings); Hub.nav('games', session, profile); Hub.footer();

  const PREMIUM_GOAL = 500;
  let saveTimer = null;
  function persist() { clearTimeout(saveTimer); saveTimer = setTimeout(async () => { try { await Hub.saveProfile(user, { settings: profile.settings }); } catch {} }, 600); }

  const cv = $('gc'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const LANES = [100, 240, 380], LANE_W = 120;
  const hudCoins = $('hudCoins'), hudScore = $('hudScore'), hudBest = $('hudBest'), gmsg = $('gmsg'), gstart = $('gstart');

  let dpr = Math.min(2, window.devicePixelRatio || 1);
  function fitCanvas() { const r = cv.getBoundingClientRect(); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); ctx.setTransform(dpr * (r.width / W), 0, 0, dpr * (r.width / W), 0, 0); }
  window.addEventListener('resize', fitCanvas); fitCanvas();

  function updateHud() { hudCoins.textContent = String(gs().coins || 0); hudBest.textContent = String(gs().dashBest || 0); }
  updateHud();

  let running = false, player, objs, t, spawnAt, score, coinsPicked;
  const ROW_Y = 185, ROW_H = 40; // the fixed "collision row" near the player

  function resetRun() {
    player = { lane: 1, x: LANES[1], jumpT: 0, duckT: 0 };
    objs = []; t = 0; spawnAt = 0.9; score = 0; coinsPicked = 0;
    gmsg.classList.add('hide');
  }

  function speedAt(tt) { return Math.min(420, 185 + tt * 9); }
  function spawnIntervalAt(tt) { return Math.max(0.46, 1.0 - tt * 0.012); }

  function spawn() {
    const lane = (Math.random() * 3) | 0;
    const roll = Math.random();
    let type = roll < 0.37 ? 'low' : roll < 0.68 ? 'high' : roll < 0.85 ? 'block' : 'coin';
    // never spawn a 'block' in all three lanes in the same wave — keep at least one lane open
    objs.push({ lane, y: -40, type });
    if (type === 'block') {
      const openLane = (lane + 1 + ((Math.random() * 2) | 0)) % 3;
      if (Math.random() < 0.4) objs.push({ lane: (openLane + 1) % 3 === lane ? openLane : (openLane + 1) % 3, y: -40, type: 'coin' });
    }
  }

  function die() {
    running = false;
    const reward = Math.max(10, Math.floor((score + coinsPicked * 5) / 40));
    gs().coins = (gs().coins || 0) + reward;
    const dist = Math.floor(score);
    if (dist > (gs().dashBest || 0)) gs().dashBest = dist;
    persist(); updateHud();
    gmsg.classList.remove('hide');
    gmsg.innerHTML = `💥 Run over — score ${dist}, +${reward} coins`;
    toast(`+${reward} coins`);
    gstart.classList.remove('hide'); $('startBtn').textContent = '▶ Run again';
    maybeNudgeClaim();
  }

  function maybeNudgeClaim() {
    if ((gs().coins || 0) >= PREMIUM_GOAL) {
      toast('🔓 Enough coins for premium — head to the Arcade to claim it');
    }
  }

  const input = { left: false, right: false };
  function changeLane(d) { player.lane = Math.max(0, Math.min(2, player.lane + d)); }
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) changeLane(-1);
    if (['ArrowRight', 'd', 'D'].includes(e.key)) changeLane(1);
    if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) { player.jumpT = 0.45; e.preventDefault(); }
    if (['ArrowDown', 's', 'S'].includes(e.key)) player.duckT = 0.45;
  });
  function tapBtn(elm, fn) { elm.addEventListener('pointerdown', (e) => { e.preventDefault(); if (running) fn(); }); }
  tapBtn($('tLeft'), () => changeLane(-1));
  tapBtn($('tRight'), () => changeLane(1));
  tapBtn($('tJump'), () => player.jumpT = 0.45);
  tapBtn($('tDuck'), () => player.duckT = 0.45);
  // swipe on the canvas itself
  let tsx = 0, tsy = 0;
  cv.addEventListener('pointerdown', (e) => { tsx = e.clientX; tsy = e.clientY; });
  cv.addEventListener('pointerup', (e) => {
    if (!running) return;
    const dx = e.clientX - tsx, dy = e.clientY - tsy;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 28) changeLane(dx > 0 ? 1 : -1);
    else if (dy < -28) player.jumpT = 0.45; else if (dy > 28) player.duckT = 0.45;
  });

  function rectsOverlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

  function step(dt) {
    t += dt; score += dt * 10;
    player.x += (LANES[player.lane] - player.x) * Math.min(1, dt * 14);
    if (player.jumpT > 0) player.jumpT -= dt;
    if (player.duckT > 0) player.duckT -= dt;

    spawnAt -= dt;
    if (spawnAt <= 0) { spawn(); spawnAt = spawnIntervalAt(t); }

    const sp = speedAt(t);
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i]; o.y += sp * dt;
      if (o.y > ROW_Y - ROW_H / 2 && o.y < ROW_Y + ROW_H / 2 && !o._hit) {
        if (o.lane === player.lane) {
          if (o.type === 'coin') { o._hit = true; coinsPicked++; }
          else if (o.type === 'low' && player.jumpT > 0) o._hit = true;
          else if (o.type === 'high' && player.duckT > 0) o._hit = true;
          else if (o.type === 'block' || o.type === 'low' || o.type === 'high') { o._hit = true; return die(); }
        }
      }
      if (o.y > 300) objs.splice(i, 1);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#0b0618'); grad.addColorStop(1, '#1a0e34');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // lane dividers
    ctx.strokeStyle = 'rgba(160,110,255,.18)'; ctx.lineWidth = 2;
    for (const lx of [LANES[0] + LANE_W / 2, LANES[1] + LANE_W / 2]) { ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, H); ctx.stroke(); }
    // a subtle scrolling "speed line" effect
    const off = (t * speedAt(t)) % 40;
    ctx.strokeStyle = 'rgba(255,255,255,.04)';
    for (let y = -40 + off; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    objs.forEach((o) => {
      const cx = LANES[o.lane] + LANE_W / 2;
      if (o.type === 'coin') { ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(cx, o.y, 8, 0, 7); ctx.fill(); }
      else if (o.type === 'low') { ctx.fillStyle = '#ff6b81'; ctx.fillRect(cx - 34, o.y - 10, 68, 20); }
      else if (o.type === 'high') { ctx.fillStyle = '#1b8cff'; ctx.fillRect(cx - 34, o.y - 46, 68, 20); }
      else { ctx.fillStyle = '#7a2cff'; ctx.fillRect(cx - 42, o.y - 60, 84, 70); }
    });

    const duck = player.duckT > 0, jump = player.jumpT > 0;
    const ph = duck ? 20 : 34, py = ROW_Y - (jump ? 26 : 0) - ph / 2 + (duck ? 10 : 0);
    ctx.fillStyle = jump ? '#4ade80' : duck ? '#fbbf24' : '#f4eeff'; ctx.shadowColor = '#7a2cff'; ctx.shadowBlur = 12;
    ctx.fillRect(player.x - 16, py, 32, ph); ctx.shadowBlur = 0;

    if (!running) return;
    ctx.fillStyle = 'rgba(244,238,255,.85)'; ctx.font = '13px ui-monospace,monospace'; ctx.fillText('score ' + Math.floor(score), 10, 18);
  }

  let lastTs = 0, raf;
  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.033, (ts - lastTs) / 1000); lastTs = ts;
    if (running && !document.hidden) step(dt);
    draw();
    raf = requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { lastTs = 0; });

  $('startBtn').onclick = () => { resetRun(); running = true; gstart.classList.add('hide'); };
  resetRun(); draw();
  raf = requestAnimationFrame(loop);
})();
