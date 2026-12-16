/* Void Trials — a small, deliberately cruel trap platformer ("Level Devil"-style: some floors lie).
   Clearing trials earns coins; enough coins unlocks a manual premium claim for the VOIDREAPER bot.
   This file is entirely self-contained front-end game logic — it never touches pairing, WhatsApp
   sessions, or any API key. Coins live in the same profiles.settings jsonb every other page already
   uses (via Hub.loadProfile/saveProfile), under the "games" key, so they're safe to extend later. */
(async function () {
  const { $, el, toast } = Hub;
  Hub.chrome();
  const session = await Hub.requireAuth(); if (!session) return;
  const user = session.user;
  let profile = await Hub.loadProfile(user);
  const gs = () => (profile.settings = profile.settings || {}, profile.settings.games = profile.settings.games || { coins: 0, cleared: [], deaths: 0 });
  Hub.applyPrefs(profile.settings); Hub.nav('games', session, profile); Hub.footer();

  const PREMIUM_GOAL = 500;
  let saveTimer = null;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await Hub.saveProfile(user, { settings: profile.settings }); } catch { /* best effort — coins also live in this tab's memory meanwhile */ }
    }, 600);
  }

  /* ---------------- levels ---------------- */
  // Coordinates are in game units (480x270 viewport, levels scroll horizontally).
  // Platform types: solid (normal), crumble (gives way ~0.45s after you land), fake (looks solid, has NO collision — you fall right through it).
  const G = 1500, MOVE = 150, JUMP = -430, MAXFALL = 820;
  const LEVELS = [
    { name: 'First Steps', reward: 40, w: 900,
      start: { x: 20, y: 200 },
      goal: { x: 850, y: 150, w: 28, h: 60 },
      plats: [
        { x: 0, y: 230, w: 160, h: 20 },
        { x: 220, y: 230, w: 90, h: 20 },
        { x: 370, y: 190, w: 70, h: 20 },
        { x: 480, y: 230, w: 60, h: 20, t: 'crumble' },
        { x: 580, y: 200, w: 80, h: 20 },
        { x: 700, y: 230, w: 220, h: 20 }
      ],
      hazards: [{ x: 160, y: 250, w: 60, h: 20 }, { x: 310, y: 250, w: 60, h: 20 }, { x: 440, y: 250, w: 40, h: 20 }, { x: 540, y: 250, w: 40, h: 20 }]
    },
    { name: 'Trust Issues', reward: 55, w: 1000,
      start: { x: 20, y: 200 },
      goal: { x: 950, y: 150, w: 28, h: 60 },
      plats: [
        { x: 0, y: 230, w: 140, h: 20 },
        { x: 200, y: 230, w: 90, h: 20, t: 'fake' },   // looks identical to a normal floor — it is not
        { x: 200, y: 250, w: 90, h: 20 },               // the REAL floor is one tile lower and half-hidden
        { x: 340, y: 210, w: 70, h: 20 },
        { x: 460, y: 230, w: 70, h: 20, t: 'fake' },
        { x: 460, y: 252, w: 70, h: 18 },
        { x: 580, y: 225, w: 60, h: 20 },
        { x: 690, y: 230, w: 300, h: 20 }
      ],
      hazards: [{ x: 140, y: 268, w: 60, h: 20 }, { x: 410, y: 268, w: 50, h: 20 }, { x: 530, y: 268, w: 50, h: 20 }, { x: 640, y: 268, w: 50, h: 20 }]
    },
    { name: 'Reverse', reward: 70, w: 1000,
      start: { x: 20, y: 200 },
      goal: { x: 950, y: 150, w: 28, h: 60 },
      reverseZone: { x1: 330, x2: 760 },
      plats: [
        { x: 0, y: 230, w: 160, h: 20 },
        { x: 220, y: 230, w: 80, h: 20 },
        { x: 330, y: 230, w: 60, h: 20 }, { x: 420, y: 190, w: 60, h: 20 }, { x: 510, y: 230, w: 60, h: 20, t: 'crumble' },
        { x: 600, y: 190, w: 60, h: 20 }, { x: 690, y: 230, w: 70, h: 20 },
        { x: 790, y: 230, w: 210, h: 20 }
      ],
      hazards: [{ x: 160, y: 268, w: 70, h: 20 }, { x: 310, y: 268, w: 20, h: 20 }, { x: 390, y: 268, w: 30, h: 20 }, { x: 480, y: 268, w: 30, h: 20 }, { x: 570, y: 268, w: 30, h: 20 }, { x: 660, y: 268, w: 30, h: 20 }, { x: 760, y: 268, w: 30, h: 20 }]
    },
    { name: 'Dark Vision', reward: 85, w: 1050,
      start: { x: 20, y: 200 },
      goal: { x: 1000, y: 150, w: 28, h: 60 },
      darkZone: { x1: 260, x2: 820, r: 70 },
      plats: [
        { x: 0, y: 230, w: 150, h: 20 },
        { x: 210, y: 230, w: 60, h: 20 },
        { x: 300, y: 230, w: 60, h: 20, t: 'fake' }, { x: 300, y: 252, w: 60, h: 18 },
        { x: 400, y: 225, w: 50, h: 20 },
        { x: 490, y: 230, w: 50, h: 20 },
        { x: 580, y: 230, w: 50, h: 20, t: 'crumble' },
        { x: 670, y: 200, w: 50, h: 20 },
        { x: 760, y: 230, w: 60, h: 20, t: 'fake' }, { x: 760, y: 252, w: 60, h: 18 },
        { x: 860, y: 230, w: 190, h: 20 }
      ],
      hazards: [{ x: 150, y: 268, w: 60, h: 20 }, { x: 360, y: 268, w: 40, h: 20 }, { x: 450, y: 268, w: 40, h: 20 }, { x: 540, y: 268, w: 40, h: 20 }, { x: 630, y: 268, w: 40, h: 20 }, { x: 720, y: 268, w: 40, h: 20 }, { x: 820, y: 268, w: 40, h: 20 }]
    },
    { name: 'Void Gate', reward: 110, w: 1200,
      start: { x: 20, y: 200 },
      goal: { x: 1150, y: 150, w: 28, h: 60 },
      reverseZone: { x1: 520, x2: 780 },
      darkZone: { x1: 780, x2: 1080, r: 65 },
      rising: { fromX: 0, speed: 9 }, // a void floor creeps up from the very start — keep moving (slow pressure, not instant death)
      plats: [
        { x: 0, y: 230, w: 140, h: 20 },
        { x: 190, y: 220, w: 60, h: 20, t: 'fake' }, { x: 190, y: 242, w: 60, h: 18 },
        { x: 290, y: 190, w: 50, h: 20 },
        { x: 380, y: 220, w: 50, h: 20, t: 'crumble' },
        { x: 470, y: 190, w: 50, h: 20 },
        { x: 560, y: 220, w: 50, h: 20 }, { x: 650, y: 190, w: 50, h: 20 }, { x: 740, y: 220, w: 50, h: 20, t: 'crumble' },
        { x: 820, y: 190, w: 50, h: 20 }, { x: 900, y: 220, w: 50, h: 20, t: 'fake' }, { x: 900, y: 242, w: 50, h: 18 },
        { x: 980, y: 190, w: 60, h: 20 },
        { x: 1070, y: 230, w: 130, h: 20 }
      ],
      hazards: []
    }
  ];

  /* ---------------- DOM / state ---------------- */
  const cv = $('gc'), ctx = cv.getContext('2d');
  const gmsg = $('gmsg'), hudCoins = $('hudCoins'), hudLevel = $('hudLevel'), hudDeaths = $('hudDeaths');
  const W = cv.width, H = cv.height;
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  function fitCanvas() {
    const r = cv.getBoundingClientRect();
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr * (r.width / W), 0, 0, dpr * (r.width / W), 0, 0);
  }
  window.addEventListener('resize', fitCanvas);

  let curLevel = 0, player, deaths, camX, t0, raf, levelStart, lastTs;
  const input = { l: false, r: false, j: false };

  function resetPlayer(lv) { player = { x: lv.start.x, y: lv.start.y, w: 13, h: 18, vx: 0, vy: 0, onGround: false }; }

  function loadLevel(i) {
    curLevel = i; const lv = LEVELS[i];
    resetPlayer(lv); deaths = 0; levelStart = performance.now();
    lv.plats.forEach((p) => { p._fallAt = null; p._gone = false; });
    hudLevel.textContent = (i + 1) + ' / ' + LEVELS.length;
    hudDeaths.textContent = '0';
    gmsg.classList.add('hide');
    renderLevelPicker();
  }

  function die() {
    deaths++; gs().deaths = (gs().deaths || 0) + 1;
    hudDeaths.textContent = String(deaths);
    const lv = LEVELS[curLevel]; resetPlayer(lv);
    lv.plats.forEach((p) => { p._fallAt = null; p._gone = false; });
    flash('💀');
  }
  let flashT = 0, flashTxt = '';
  function flash(txt) { flashTxt = txt; flashT = performance.now() + 450; }

  function clearLevel() {
    const lv = LEVELS[curLevel];
    const reward = Math.max(15, lv.reward - deaths * 3);
    gs().coins = (gs().coins || 0) + reward;
    if (!gs().cleared.includes(curLevel)) gs().cleared.push(curLevel);
    persist(); updateHud();
    const next = curLevel + 1;
    gmsg.classList.remove('hide');
    gmsg.innerHTML = `🏁 <b>${esc(lv.name)}</b> cleared — +${reward} coins${deaths ? ` (${deaths} deaths)` : ' (flawless!)'}`;
    toast(`+${reward} coins`);
    maybeShowClaim();
    setTimeout(() => { if (next < LEVELS.length) loadLevel(next); else { gmsg.innerHTML = '👑 All trials cleared. Keep replaying any trial for more coins.'; loadLevel(curLevel); } }, 1400);
  }

  function esc(s) { return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }

  function updateHud() { hudCoins.textContent = String(gs().coins || 0); }

  function renderLevelPicker() {
    const box = $('levelPicker'); box.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const locked = i > 0 && !gs().cleared.includes(i - 1) && !gs().cleared.includes(i);
      const b = document.createElement('button');
      b.className = 'lvlbtn' + (i === curLevel ? ' on' : '') + (locked ? ' locked' : '');
      b.textContent = (locked ? '🔒 ' : (gs().cleared.includes(i) ? '✓ ' : '')) + (i + 1) + '. ' + lv.name;
      b.disabled = locked;
      b.onclick = () => loadLevel(i);
      box.append(b);
    });
  }

  let nudged = false;
  function maybeShowClaim() {
    if ((gs().coins || 0) >= PREMIUM_GOAL && !nudged) { nudged = true; toast('🔓 Enough coins for premium — head to the Arcade to claim it'); }
  }

  /* ---------------- input ---------------- */
  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) input.l = true;
    if (['ArrowRight', 'd', 'D'].includes(e.key)) input.r = true;
    if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) { input.j = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) input.l = false;
    if (['ArrowRight', 'd', 'D'].includes(e.key)) input.r = false;
    if ([' ', 'ArrowUp', 'w', 'W'].includes(e.key)) input.j = false;
  });
  function bindHold(elm, on, off) {
    const down = (e) => { e.preventDefault(); on(); }; const up = (e) => { e.preventDefault(); off(); };
    elm.addEventListener('pointerdown', down); elm.addEventListener('pointerup', up);
    elm.addEventListener('pointerleave', up); elm.addEventListener('pointercancel', up);
  }
  bindHold($('tLeft'), () => input.l = true, () => input.l = false);
  bindHold($('tRight'), () => input.r = true, () => input.r = false);
  bindHold($('tJump'), () => input.j = true, () => input.j = false);

  /* ---------------- loop ---------------- */
  function rectsOverlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

  function step(dt) {
    const lv = LEVELS[curLevel];
    const reversed = lv.reverseZone && player.x >= lv.reverseZone.x1 && player.x <= lv.reverseZone.x2;
    const left = reversed ? input.r : input.l, right = reversed ? input.l : input.r;
    player.vx = left ? -MOVE : right ? MOVE : 0;
    if (input.j && player.onGround) { player.vy = JUMP; player.onGround = false; }
    player.vy = Math.min(MAXFALL, player.vy + G * dt);
    player.x = Math.max(0, Math.min(lv.w - player.w, player.x + player.vx * dt));
    player.y += player.vy * dt;
    player.onGround = false;

    lv.plats.forEach((p) => {
      if (p.t === 'fake' || p._gone) return;
      const feet = { x: player.x, y: player.y + player.h - 1, w: player.w, h: 2 };
      const top = { x: p.x, y: p.y, w: p.w, h: p.h };
      if (player.vy >= 0 && rectsOverlap(feet, top) && player.y + player.h - player.vy * dt <= p.y + 6) {
        player.y = p.y - player.h; player.vy = 0; player.onGround = true;
        if (p.t === 'crumble' && p._fallAt == null) p._fallAt = performance.now() + 420;
      }
    });
    lv.plats.forEach((p) => { if (p.t === 'crumble' && p._fallAt && performance.now() > p._fallAt) p._gone = true; });

    const pbox = { x: player.x + 2, y: player.y + 2, w: player.w - 4, h: player.h - 4 };
    for (const h of lv.hazards || []) if (rectsOverlap(pbox, h)) return die();
    if (lv.rising) {
      const riseY = 270 - (performance.now() - levelStart) / 1000 * lv.rising.speed;
      if (player.y + player.h > riseY && (performance.now() - levelStart) > 600) return die();
      lv._riseY = riseY;
    }
    if (player.y > 300) return die();
    if (rectsOverlap(player, lv.goal)) return clearLevel();
  }

  function draw() {
    const lv = LEVELS[curLevel];
    camX = Math.max(0, Math.min(lv.w - W, player.x - W / 2));
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#0b0618'); grad.addColorStop(1, '#160a2c');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(-camX, 0);

    // goal portal
    ctx.fillStyle = '#7a2cff'; ctx.shadowColor = '#c9a0ff'; ctx.shadowBlur = 16;
    ctx.fillRect(lv.goal.x, lv.goal.y, lv.goal.w, lv.goal.h); ctx.shadowBlur = 0;

    lv.plats.forEach((p) => {
      if (p._gone) return;
      if (p.t === 'fake') { ctx.fillStyle = '#2a1a4a'; ctx.fillRect(p.x, p.y, p.w, p.h); ctx.strokeStyle = 'rgba(160,110,255,.35)'; ctx.strokeRect(p.x + .5, p.y + .5, p.w - 1, p.h - 1); return; }
      ctx.fillStyle = p.t === 'crumble' && p._fallAt ? '#ff6b81' : '#2a1a4a';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeStyle = 'rgba(201,160,255,.5)'; ctx.strokeRect(p.x + .5, p.y + .5, p.w - 1, p.h - 1);
    });
    ctx.fillStyle = '#ff2d55';
    (lv.hazards || []).forEach((h) => { for (let x = h.x; x < h.x + h.w; x += 10) { ctx.beginPath(); ctx.moveTo(x, h.y + h.h); ctx.lineTo(x + 5, h.y); ctx.lineTo(x + 10, h.y + h.h); ctx.fill(); } });
    if (lv.rising && lv._riseY != null) { ctx.fillStyle = 'rgba(122,44,255,.5)'; ctx.fillRect(0, lv._riseY, lv.w, 270 - lv._riseY); }

    // player
    ctx.fillStyle = '#f4eeff'; ctx.shadowColor = '#7a2cff'; ctx.shadowBlur = 10;
    ctx.fillRect(player.x, player.y, player.w, player.h); ctx.shadowBlur = 0;
    ctx.restore();

    if (lv.darkZone && player.x >= lv.darkZone.x1 - 120 && player.x <= lv.darkZone.x2 + 120) {
      const px = player.x - camX + player.w / 2, py = player.y + player.h / 2;
      ctx.save(); ctx.fillStyle = 'rgba(2,1,6,.97)'; ctx.fillRect(0, 0, W, H);
      const g2 = ctx.createRadialGradient(px, py, 0, px, py, lv.darkZone.r);
      g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(px, py, lv.darkZone.r, 0, 7); ctx.fill();
      ctx.restore();
    }
    if (performance.now() < flashT) { ctx.save(); ctx.font = '28px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(flashTxt, W / 2, H / 2); ctx.restore(); }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.033, (ts - lastTs) / 1000); lastTs = ts;
    if (!document.hidden) { step(dt); draw(); }
    raf = requestAnimationFrame(loop);
  }

  updateHud(); maybeShowClaim(); fitCanvas(); loadLevel(0);
  raf = requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { lastTs = 0; });
})();
