(() => {
  const canvas = document.getElementById('icefield-canvas');
  const ctx = canvas.getContext('2d');

  // UI Elements
  const elPower = document.getElementById('val-power');
  const elTemp = document.getElementById('val-temp');
  const elCores = document.getElementById('val-cores');
  const elIntegrity = document.getElementById('val-integrity');
  const elRelay = document.getElementById('val-relay');

  const barPower = document.getElementById('bar-power');
  const barTemp = document.getElementById('bar-temp');
  const barCores = document.getElementById('bar-cores');
  const barIntegrity = document.getElementById('bar-integrity');
  const barRelay = document.getElementById('bar-relay');

  const elWeatherName = document.getElementById('weather-name');
  const elWeatherIcon = document.getElementById('weather-icon');
  const elAmbientTemp = document.getElementById('ambient-temp');
  const logList = document.getElementById('log-list');

  const inspector = document.getElementById('inspector');
  const inspTitle = document.getElementById('insp-title');
  const inspDesc = document.getElementById('insp-desc');
  const inspStats = document.getElementById('insp-stats');
  const inspUpgrade = document.getElementById('insp-upgrade');
  const inspRepair = document.getElementById('insp-repair');
  const inspClose = document.getElementById('insp-close');

  const modalOverlay = document.getElementById('modal-overlay');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalStartBtn = document.getElementById('modal-start-btn');

  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');

  // Weather states
  const WEATHERS = [
    { name: 'ALPINE CLEAR', icon: '☀', wind: 1.0, ambient: -20, snow: 45 },
    { name: 'HIGHLAND SNOW', icon: '❄', wind: 1.35, ambient: -28, snow: 130 },
    { name: 'WHITEOUT BLIZZARD', icon: '🌬', wind: 1.9, ambient: -42, snow: 260 },
    { name: 'AURORA NIGHT', icon: '🌌', wind: 0.8, ambient: -32, snow: 70 }
  ];

  // Twin-Motor Voltage & Polarity Challenges (2 Levels)
  const CHALLENGES = [
    { name: 'Level 1: Balanced Crossing', targetA: 120, polA: '+', polB: '-' },
    { name: 'Level 2: Heavy Cryo-Load', targetA: 156, polA: '-', polB: '+' }
  ];

  // Game State
  const state = {
    running: false,
    paused: false,
    gameOver: false,
    time: 0,
    day: 1,
    weatherIdx: 0,
    weatherTimer: 22,

    // Resources
    power: 120,
    maxPower: 220,
    coreTemp: -4.0,
    cryoCores: 14,
    integrity: 100,
    relayCharge: 0,

    // Potentiometers (0 - 100)
    dials: {
      thermal: 50,
      turbine: 55,
      drill: 40,
      voltage: 50
    },

    challengeIdx: 0,
    challengeHold: 0,
    score: 0,
    polA: '+',
    polB: '-',
    tutorialMode: false,
    tutorialStep: 1,

    structures: [],
    selectedId: null,
    particles: [],
    crevasses: [],
    cornices: []
  };

  let toastTimer = null;
  function showCompletionMessage(title, sub) {
    const toast = document.getElementById('completion-toast');
    const tTitle = document.getElementById('toast-title');
    const tSub = document.getElementById('toast-sub');
    if (!toast || !tTitle || !tSub) return;
    tTitle.textContent = title;
    tSub.textContent = sub;
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
  }

  function logEvent(msg, level = 'info') {
    const li = document.createElement('li');
    li.textContent = `[D${state.day}] ${msg}`;
    if (level === 'warn') li.className = 'warn';
    if (level === 'crit') li.className = 'crit';
    logList.prepend(li);
    while (logList.children.length > 6) {
      logList.removeChild(logList.lastChild);
    }
  }

  function resetGame() {
    state.running = true;
    state.paused = false;
    state.gameOver = false;
    state.time = 0;
    state.day = 1;
    state.weatherIdx = 0;
    state.weatherTimer = 22;

    state.power = 120;
    state.coreTemp = -4.0;
    state.cryoCores = 14;
    state.integrity = 100;
    state.relayCharge = 0;

    state.dials.thermal = 50;
    state.dials.turbine = 55;
    state.dials.drill = 40;
    state.dials.voltage = 50;
    state.challengeIdx = 0;
    state.challengeHold = 0;
    state.score = 0;
    state.polA = '+';
    state.polB = '-';
    updatePolarityButtons();
    updateAllDialVisuals();

    state.selectedId = null;
    inspector.classList.add('hidden');
    logList.innerHTML = '';

    // Initial 2D icefield structures (normalized 0..1 coordinates)
    state.structures = [
      {
        id: 'core-1',
        type: 'core',
        name: 'THERMAL CORE',
        desc: 'Central alpine reactor. Keeps the station habitable.',
        nx: 0.5,
        ny: 0.52,
        level: 1,
        hp: 100
      },
      {
        id: 'relay-1',
        type: 'relay',
        name: 'ALPINE RELAY',
        desc: 'Long-range telemetrydish. Charge to 100% to win.',
        nx: 0.5,
        ny: 0.25,
        level: 1,
        hp: 100
      },
      {
        id: 'turb-1',
        type: 'turbine',
        name: 'WIND TURBINE',
        desc: 'Converts katabatic alpine winds into electrical power.',
        nx: 0.26,
        ny: 0.42,
        level: 1,
        hp: 100
      },
      {
        id: 'heat-1',
        type: 'heater',
        name: 'HEATER ARRAY',
        desc: 'Radiates thermal energy across the icefield.',
        nx: 0.66,
        ny: 0.58,
        level: 1,
        hp: 100
      },
      {
        id: 'drill-1',
        type: 'drill',
        name: 'CRYO DRILL',
        desc: 'Extracts Cryo-Cores from deep glacial strata.',
        nx: 0.34,
        ny: 0.72,
        level: 1,
        hp: 100
      }
    ];

    state.crevasses = [
      { nx: 0.18, ny: 0.68, w: 0.12, ang: 0.3 },
      { nx: 0.78, ny: 0.38, w: 0.14, ang: -0.4 },
      { nx: 0.62, ny: 0.80, w: 0.10, ang: 0.15 }
    ];

    state.cornices = [
      { nx: 0.14, ny: 0.28, baseNx: 0.14, w: 0.11, phase: 0, speed: 0.9 },
      { nx: 0.45, ny: 0.24, baseNx: 0.45, w: 0.13, phase: 2.1, speed: 1.2 },
      { nx: 0.82, ny: 0.27, baseNx: 0.82, w: 0.12, phase: 4.2, speed: 1.0 }
    ];

    initParticles();
    logEvent('Station initialized. Balance dials & charge the Relay.');
  }

  function initParticles() {
    state.particles = [];
    for (let i = 0; i < 260; i++) {
      state.particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1 + Math.random() * 2.2,
        speed: 0.6 + Math.random() * 1.8,
        drift: 0.4 + Math.random() * 1.2
      });
    }
  }

  function resizeCanvas() {
    const wrap = document.getElementById('viewport-wrap');
    canvas.width = wrap.clientWidth;
    canvas.height = wrap.clientHeight;
    if (state.particles.length === 0) initParticles();
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Potentiometer Dial Interaction
  function updateDialVisual(key) {
    const val = state.dials[key];
    const knob = document.getElementById(`dial-${key}`);
    const readout = document.getElementById(`readout-${key}`);
    if (key === 'voltage') {
      const vA = Math.round((val / 100) * 240);
      const vB = 240 - vA;
      const isBalanced = Math.abs(vA - vB) <= 24;
      const wiper = document.getElementById('voltage-wiper');
      const fill = document.getElementById('voltage-fill');
      if (wiper) wiper.style.left = `${val}%`;
      if (fill) fill.style.width = `${val}%`;
      knob.setAttribute('aria-valuenow', Math.round(val));

      const elA = document.getElementById('motor-a-val');
      const elB = document.getElementById('motor-b-val');
      const barA = document.getElementById('motor-a-bar');
      const barB = document.getElementById('motor-b-bar');
      if (elA) elA.textContent = `${vA}V`;
      if (elB) elB.textContent = `${vB}V`;
      if (barA) {
        barA.style.width = `${val}%`;
        barA.classList.toggle('warn', !isBalanced);
      }
      if (barB) {
        barB.style.width = `${100 - val}%`;
        barB.classList.toggle('warn', !isBalanced);
      }
    } else {
      const angle = -135 + (val / 100) * 270;
      knob.style.transform = `rotate(${angle}deg)`;
      readout.textContent = `${Math.round(val)}%`;
    }
  }

  function updateAllDialVisuals() {
    ['thermal', 'turbine', 'drill', 'voltage'].forEach(updateDialVisual);
  }

  document.querySelectorAll('.dial-unit').forEach((unit) => {
    const key = unit.dataset.dial;
    const knob = unit.querySelector('.dial-knob, .slider-pot');
    let dragging = false;
    let startPos = 0;
    let startVal = 0;

    knob.addEventListener('mousedown', (e) => {
      window.alpineAudio.init();
      dragging = true;
      startPos = key === 'voltage' ? e.clientX : e.clientY;
      startVal = state.dials[key];
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const delta = key === 'voltage' ? (e.clientX - startPos) * 0.8 : (startPos - e.clientY) * 0.65;
      const next = Math.max(0, Math.min(100, Math.round(startVal + delta)));
      if (next !== state.dials[key]) {
        state.dials[key] = next;
        updateDialVisual(key);
        if (next % 5 === 0) window.alpineAudio.playClick(500 + next * 3);
      }
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });

    knob.addEventListener('wheel', (e) => {
      e.preventDefault();
      window.alpineAudio.init();
      const step = e.deltaY < 0 ? 4 : -4;
      const next = Math.max(0, Math.min(100, state.dials[key] + step));
      if (next !== state.dials[key]) {
        state.dials[key] = next;
        updateDialVisual(key);
        window.alpineAudio.playClick(500 + next * 3);
      }
    });

    knob.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 1 : 2;
      let delta = 0;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') delta = step;
      if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') delta = -step;
      if (delta !== 0) {
        e.preventDefault();
        window.alpineAudio.init();
        const next = Math.max(0, Math.min(100, state.dials[key] + delta));
        if (next !== state.dials[key]) {
          state.dials[key] = next;
          updateDialVisual(key);
          window.alpineAudio.playClick(500 + next * 3);
        }
      }
    });
  });

  function updatePolarityButtons() {
    const btnA = document.getElementById('pol-a');
    const btnB = document.getElementById('pol-b');
    if (btnA) {
      btnA.textContent = state.polA;
      btnA.className = `pol-btn ${state.polA === '+' ? 'pos' : 'neg'}`;
    }
    if (btnB) {
      btnB.textContent = state.polB;
      btnB.className = `pol-btn ${state.polB === '+' ? 'pos' : 'neg'}`;
    }
  }

  document.getElementById('pol-a')?.addEventListener('click', () => {
    window.alpineAudio.init();
    state.polA = state.polA === '+' ? '-' : '+';
    updatePolarityButtons();
    window.alpineAudio.playClick(state.polA === '+' ? 760 : 480);
  });

  document.getElementById('pol-b')?.addEventListener('click', () => {
    window.alpineAudio.init();
    state.polB = state.polB === '+' ? '-' : '+';
    updatePolarityButtons();
    window.alpineAudio.playClick(state.polB === '+' ? 760 : 480);
  });

  // Number keys 1-4 focus each potentiometer
  window.addEventListener('keydown', (e) => {
    const keys = ['thermal', 'turbine', 'drill', 'voltage'];
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < keys.length) {
      document.getElementById(`dial-${keys[idx]}`)?.focus();
    }
  });

  // Canvas Click -> Select Structure
  canvas.addEventListener('click', (e) => {
    if (!state.running || state.gameOver) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    let hit = null;
    for (const s of state.structures) {
      const sx = s.nx * canvas.width;
      const sy = s.ny * canvas.height;
      if (Math.hypot(mx - sx, my - sy) < 28) {
        hit = s;
        break;
      }
    }

    if (hit) {
      state.selectedId = hit.id;
      showInspector(hit);
      window.alpineAudio.playClick(740);
    } else {
      state.selectedId = null;
      inspector.classList.add('hidden');
    }
  });

  function showInspector(s) {
    inspector.classList.remove('hidden');
    inspTitle.textContent = `${s.name} (LV.${s.level})`;
    inspDesc.textContent = s.desc;
    inspStats.innerHTML = `
      <div>INTEGRITY: ${Math.round(s.hp)}%</div>
      <div>STATUS: ${s.hp > 25 ? 'OPERATIONAL' : 'DAMAGED'}</div>
    `;
    const upgCost = 6 + s.level * 4;
    inspUpgrade.textContent = `UPGRADE (${upgCost} CORES)`;
    inspUpgrade.disabled = state.cryoCores < upgCost || s.level >= 4;
    inspRepair.disabled = state.cryoCores < 4 || s.hp >= 100;
  }

  inspClose.addEventListener('click', () => {
    state.selectedId = null;
    inspector.classList.add('hidden');
  });

  inspUpgrade.addEventListener('click', () => {
    const s = state.structures.find((x) => x.id === state.selectedId);
    if (!s) return;
    const cost = 6 + s.level * 4;
    if (state.cryoCores >= cost && s.level < 4) {
      state.cryoCores -= cost;
      s.level += 1;
      window.alpineAudio.playBuild();
      logEvent(`Upgraded ${s.name} to Lv.${s.level}.`);
      showInspector(s);
    }
  });

  inspRepair.addEventListener('click', () => {
    const s = state.structures.find((x) => x.id === state.selectedId);
    if (!s) return;
    if (state.cryoCores >= 4 && s.hp < 100) {
      state.cryoCores -= 4;
      s.hp = Math.min(100, s.hp + 45);
      window.alpineAudio.playBuild();
      logEvent(`Repaired ${s.name}.`);
      showInspector(s);
    }
  });

  // Build & Operation Buttons
  function addStructure(type, name, desc, cost) {
    if (state.cryoCores < cost) return;
    state.cryoCores -= cost;
    const angle = Math.random() * Math.PI * 2;
    const dist = 0.16 + Math.random() * 0.18;
    const nx = Math.max(0.12, Math.min(0.88, 0.5 + Math.cos(angle) * dist * 1.3));
    const ny = Math.max(0.18, Math.min(0.84, 0.52 + Math.sin(angle) * dist));
    state.structures.push({
      id: `${type}-${Date.now()}`,
      type,
      name,
      desc,
      nx,
      ny,
      level: 1,
      hp: 100
    });
    window.alpineAudio.playBuild();
    logEvent(`Deployed new ${name}.`);
  }

  document.getElementById('btn-build-turbine').addEventListener('click', () => {
    addStructure('turbine', 'WIND TURBINE', 'Converts alpine winds into power.', 10);
  });
  document.getElementById('btn-build-heater').addEventListener('click', () => {
    addStructure('heater', 'HEATER ARRAY', 'Radiates thermal energy across the icefield.', 8);
  });
  document.getElementById('btn-build-drill').addEventListener('click', () => {
    addStructure('drill', 'CRYO DRILL', 'Extracts Cryo-Cores from deep glacial strata.', 12);
  });
  document.getElementById('btn-stabilize').addEventListener('click', () => {
    if (state.cryoCores >= 6 && state.integrity < 100) {
      state.cryoCores -= 6;
      state.integrity = Math.min(100, state.integrity + 18);
      window.alpineAudio.playBuild();
      logEvent('Ice shelf reinforced (+18% Integrity).');
    }
  });
  document.getElementById('btn-charge-relay').addEventListener('click', () => {
    if (state.cryoCores >= 10 && state.power >= 25) {
      state.cryoCores -= 10;
      state.power -= 25;
      state.relayCharge = Math.min(100, state.relayCharge + 15);
      window.alpineAudio.playBuild();
      logEvent('Alpine Relay pulsed (+15% Charge).');
    }
  });

  // Pause & Mute
  btnMute.addEventListener('click', () => {
    window.alpineAudio.init();
    const muted = window.alpineAudio.toggleMute();
    btnMute.textContent = muted ? '🔇' : '🔊';
  });

  btnPause.addEventListener('click', () => {
    if (!state.running || state.gameOver) return;
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? '▶' : '⏸';
  });

  modalStartBtn.addEventListener('click', () => {
    window.alpineAudio.init();
    window.alpineAudio.startMusic();
    state.tutorialMode = false;
    document.getElementById('tutorial-banner')?.classList.add('hidden');
    document.getElementById('modal-next-btn')?.classList.add('hidden');
    document.getElementById('modal-tutorial-btn')?.classList.remove('hidden');
    modalOverlay.classList.add('hidden');
    resetGame();
  });

  document.getElementById('modal-next-btn')?.addEventListener('click', () => {
    window.alpineAudio.init();
    window.alpineAudio.startMusic();
    const nextLvl = state.challengeIdx + 1;
    const prevScore = state.score;
    resetGame();
    state.challengeIdx = nextLvl;
    state.score = prevScore;
    document.getElementById('modal-next-btn')?.classList.add('hidden');
    modalOverlay.classList.add('hidden');
    logEvent(`Advanced to Level ${nextLvl + 1}!`);
  });

  document.getElementById('modal-tutorial-btn')?.addEventListener('click', () => {
    window.alpineAudio.init();
    window.alpineAudio.startMusic();
    modalOverlay.classList.add('hidden');
    resetGame();
    state.tutorialMode = true;
    state.tutorialStep = 1;
    state.polA = '+';
    state.polB = '+'; // Start with mismatch so player learns to pair opposite polarities
    state.dials.voltage = 25; // Start off-center (60V / 180V)
    updatePolarityButtons();
    updateAllDialVisuals();
    document.getElementById('tutorial-banner')?.classList.remove('hidden');
    document.getElementById('tut-text').textContent =
      'Step 1: Click a polarity block (+ or -) on Motor A or B so they are opposite.';
  });

  document.getElementById('tut-exit-btn')?.addEventListener('click', () => {
    state.tutorialMode = false;
    document.getElementById('tutorial-banner')?.classList.add('hidden');
    resetGame();
  });

  // Simulation Tick (1s interval)
  let accum = 0;
  let lastTs = performance.now();

  function simulate(dt) {
    if (!state.running || state.paused || state.gameOver) return;

    if (state.tutorialMode) {
      const tutText = document.getElementById('tut-text');
      const vA = (state.dials.voltage / 100) * 240;
      const opposite = state.polA !== state.polB;
      const aligned = Math.abs(vA - 120) <= 15;

      if (state.tutorialStep === 1 && opposite) {
        state.tutorialStep = 2;
        if (tutText) tutText.textContent = 'Task 1: Drag the Bridge Voltage wiper to 120V / 120V (±15V) to stabilize the bridge.';
        window.alpineAudio.playBuild();
      } else if (state.tutorialStep === 2 && opposite && aligned) {
        state.tutorialStep = 3;
        if (tutText) tutText.textContent = 'Task 2: Now adjust Bridge Voltage to 156V / 84V (±15V) to clear the ice-ridge load.';
        window.alpineAudio.playBuild();
      } else if (state.tutorialStep === 3 && opposite && Math.abs(vA - 156) <= 15) {
        state.tutorialStep = 4;
        if (tutText) tutText.textContent = 'Tutorial Complete! Click SKIP TO STATION to begin the main mission.';
        showCompletionMessage('TUTORIAL BRIDGES COMPLETE!', 'You mastered polarity pairing & potentiometer alignment.');
        window.alpineAudio.playBuild();
      }
      return;
    }

    state.time += dt;
    state.weatherTimer -= dt;
    if (state.weatherTimer <= 0) {
      state.weatherIdx = (state.weatherIdx + 1) % WEATHERS.length;
      state.weatherTimer = 20 + Math.random() * 12;
      if (state.weatherIdx === 0) state.day += 1;
      const w = WEATHERS[state.weatherIdx];
      logEvent(`Weather shift: ${w.name} (${w.ambient}°C)`, state.weatherIdx === 2 ? 'warn' : 'info');
      if (state.weatherIdx === 2) window.alpineAudio.playAlert();
    }

    const weather = WEATHERS[state.weatherIdx];
    const thermalBias = state.dials.thermal / 100;
    const turbineExc = state.dials.turbine / 100;
    const drillFreq = state.dials.drill / 100;
    const voltageRatio = state.dials.voltage / 100;

    // Count operational structures
    let turbines = 0;
    let heaters = 0;
    let drills = 0;
    for (const s of state.structures) {
      const eff = s.hp > 20 ? s.level : 0.25;
      if (s.type === 'turbine') turbines += eff;
      if (s.type === 'heater') heaters += eff;
      if (s.type === 'drill') drills += eff;
    }

    // Power balance (including dual-motor bridge load & mismatch waste)
    const bridgeLoad = 4.5 + (state.polA === state.polB ? 5.0 : 0);
    const powerGen = turbines * (5.5 + turbineExc * 9.5) * weather.wind;
    const powerUse =
      2.5 +
      bridgeLoad +
      heaters * thermalBias * 6.5 +
      drills * drillFreq * 7.5 +
      thermalBias * 4.0;

    state.power = Math.max(0, Math.min(state.maxPower, state.power + (powerGen - powerUse) * dt));

    // Core Temperature
    const heatOutput = (heaters * 1.15 + 0.8) * thermalBias * (state.power > 5 ? 1 : 0.15);
    const ambientPull = (weather.ambient - state.coreTemp) * 0.032;
    state.coreTemp += (heatOutput * 0.9 + ambientPull) * dt;

    // Cryo-Core Extraction
    if (state.power > 8 && drills > 0) {
      state.cryoCores += drills * drillFreq * 0.42 * dt;
    }

    // Shelf Integrity
    let integrityDelta = 0;
    if (state.coreTemp > 3.5) {
      integrityDelta -= (state.coreTemp - 3.5) * 0.45;
    }
    if (drillFreq > 0.72) {
      integrityDelta -= (drillFreq - 0.72) * 2.4;
    }
    // Dual-motor voltage divider: 240V split between Motor A and Motor B
    const vA = voltageRatio * 240;
    const vB = 240 - vA;
    const ch = CHALLENGES[state.challengeIdx % CHALLENGES.length];
    const targetB = 240 - ch.targetA;
    const polMatch = state.polA === ch.polA && state.polB === ch.polB;
    const inTarget = Math.abs(vA - ch.targetA) <= 15 && polMatch;

    if (inTarget) {
      integrityDelta += 0.45;
      state.challengeHold += dt * 28;
      if (state.challengeHold >= 100) {
        state.challengeHold = 0;
        state.challengeIdx += 1;
        state.score += 250;
        state.cryoCores += 6;
        state.relayCharge = Math.min(100, state.relayCharge + 12);
        window.alpineAudio.playLevelComplete();
        const nextCh = CHALLENGES[state.challengeIdx % CHALLENGES.length];
        showCompletionMessage(`STABLE BRIDGE: ${ch.name.toUpperCase()}`, '+6 CRYO-CORES • +12% RELAY CHARGE');
        logEvent(`Challenge "${ch.name}" complete! +6 Cores, +12% Relay. Next: ${nextCh.name}`);
      }
    } else {
      state.challengeHold = Math.max(0, state.challengeHold - dt * 15);
      integrityDelta -= 0.6;
    }

    const elTarget = document.getElementById('bridge-challenge-target');
    if (elTarget) {
      elTarget.textContent = `TARGET: ${ch.targetA}V(${ch.polA}) / ${targetB}V(${ch.polB}) (${Math.round(state.challengeHold)}%)`;
      elTarget.style.color = inTarget ? '#34d399' : '#f59e0b';
    }
    if (weather.wind > 1.6 && turbineExc > 0.8) {
      // Blizzard wear on turbines
      state.structures.forEach((s) => {
        if (s.type === 'turbine') s.hp = Math.max(10, s.hp - 1.2 * dt);
      });
    }
    state.integrity = Math.max(0, Math.min(100, state.integrity + integrityDelta * dt));

    // Continuously moving shearing snow cornices & collision detection
    let isCorniceShearing = false;
    state.structures.forEach((s) => { s.hitFlash = false; });

    state.cornices.forEach((c) => {
      c.phase += dt * c.speed * weather.wind;
      c.nx += dt * 0.035 * c.speed * weather.wind;
      if (c.nx > 0.92) c.nx = 0.08;

      // 1. Collision: Moving Cornice <-> Bridge Sections (Crevasses)
      state.crevasses.forEach((cr) => {
        if (Math.abs(c.nx - cr.nx) < 0.06) {
          isCorniceShearing = true;
          state.integrity = Math.max(0, state.integrity - (inTarget ? 0.35 : 1.8) * dt);
        }
      });

      // 2. Collision: Moving Cornice <-> Station Structures
      state.structures.forEach((s) => {
        const dist = Math.hypot(c.nx - s.nx, (c.ny + 0.06) - s.ny);
        if (dist < 0.085) {
          s.hitFlash = true;
          s.hp = Math.max(10, s.hp - 4.5 * dt);
        }
      });
    });

    // Require precise timing: lock-in only advances during clear window (no cornice shearing)
    if (inTarget && isCorniceShearing) {
      state.challengeHold = Math.max(0, state.challengeHold - dt * 10);
      const elTarget = document.getElementById('bridge-challenge-target');
      if (elTarget) {
        elTarget.textContent = `SHEAR WINDOW — HOLD! (${Math.round(state.challengeHold)}%)`;
        elTarget.style.color = '#f87171';
      }
    }

    // Passive Relay trickle if power is healthy and ice bridges are on target
    if (state.power > 40 && inTarget) {
      state.relayCharge = Math.min(100, state.relayCharge + 0.65 * dt);
    }

    // Check Win / Loss
    if (state.relayCharge >= 100) {
      endGame(true, 'Alpine Relay reached 100% charge! Telemetry transmitted to orbit.');
    } else if (state.power <= 0) {
      endGame(false, 'Electrical Energy depleted (0 kW). Total station blackout.');
    } else if (state.coreTemp <= -30) {
      endGame(false, 'Core Temperature dropped below -30°C. The station froze solid.');
    } else if (state.integrity <= 0) {
      endGame(false, 'Shelf Integrity hit 0%. The glacier shelf collapsed.');
    }
  }

  function endGame(victory, reason) {
    state.gameOver = true;
    state.running = false;
    const mins = String(Math.floor(state.time / 60)).padStart(2, '0');
    const secs = String(Math.floor(state.time % 60)).padStart(2, '0');
    const isFinalLevel = state.challengeIdx >= 1;
    modalTitle.textContent = victory
      ? (isFinalLevel ? 'ALL 2 LEVELS COMPLETE — VICTORY' : 'LEVEL 1 COMPLETE — VICTORY')
      : 'STATION LOST — GAME OVER';
    modalTitle.style.color = victory ? '#34d399' : '#f87171';
    modalBody.textContent = `${reason} | Level ${Math.min(2, state.challengeIdx + 1)}/2 • Score: ${state.score} • Time: ${mins}:${secs}`;
    modalStartBtn.textContent = 'RESTART';
    document.getElementById('modal-next-btn')?.classList.toggle('hidden', !victory || isFinalLevel);
    document.getElementById('modal-tutorial-btn')?.classList.add('hidden');
    modalOverlay.classList.remove('hidden');
  }

  function updateHUD() {
    const elLvlScore = document.getElementById('val-level-score');
    const elTimer = document.getElementById('val-timer');
    if (elLvlScore) elLvlScore.textContent = `LVL ${Math.min(2, state.challengeIdx + 1)}/2 • ${state.score}`;
    if (elTimer) {
      const mins = String(Math.floor(state.time / 60)).padStart(2, '0');
      const secs = String(Math.floor(state.time % 60)).padStart(2, '0');
      elTimer.textContent = `${mins}:${secs}`;
    }

    elPower.textContent = `${Math.round(state.power)} kW`;
    barPower.style.width = `${(state.power / state.maxPower) * 100}%`;
    barPower.style.background = state.power < 35 ? '#f87171' : '';

    elTemp.textContent = `${state.coreTemp.toFixed(1)} °C`;
    const tempPct = Math.max(0, Math.min(100, ((state.coreTemp + 30) / 40) * 100));
    barTemp.style.width = `${tempPct}%`;

    elCores.textContent = `${Math.floor(state.cryoCores)}`;
    barCores.style.width = `${Math.min(100, (state.cryoCores / 40) * 100)}%`;

    elIntegrity.textContent = `${Math.round(state.integrity)}%`;
    barIntegrity.style.width = `${state.integrity}%`;

    elRelay.textContent = `${Math.round(state.relayCharge)}%`;
    barRelay.style.width = `${state.relayCharge}%`;

    const w = WEATHERS[state.weatherIdx];
    elWeatherName.textContent = w.name;
    elWeatherIcon.textContent = w.icon;
    elAmbientTemp.textContent = `EXT: ${w.ambient}°C | DAY ${state.day}`;

    // Update build button states
    document.querySelectorAll('.op-btn').forEach((btn) => {
      const cost = Number(btn.dataset.cost || 0);
      btn.disabled = state.cryoCores < cost;
    });
  }

  // 2D Alpine Environment Renderer
  function drawAlpineEnvironment(w, h, weather) {
    // 1. Alpine Sky & Glacial Horizon
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#05101c');
    skyGrad.addColorStop(0.28, '#0c2338');
    skyGrad.addColorStop(0.55, '#133754');
    skyGrad.addColorStop(1, '#1a496b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Aurora shimmer during Aurora Night
    if (state.weatherIdx === 3) {
      const aur = ctx.createLinearGradient(0, 0, w, h * 0.38);
      aur.addColorStop(0, 'rgba(52, 211, 153, 0.16)');
      aur.addColorStop(0.5, 'rgba(56, 189, 248, 0.18)');
      aur.addColorStop(1, 'rgba(167, 139, 250, 0.14)');
      ctx.fillStyle = aur;
      ctx.fillRect(0, 0, w, h * 0.42);
    }

    // 2. Distant Snowy Mountain Range
    const farPeaks = [
      [0, 0.24], [0.08, 0.11], [0.17, 0.19], [0.27, 0.07], [0.38, 0.18],
      [0.49, 0.09], [0.60, 0.17], [0.71, 0.06], [0.82, 0.16], [0.92, 0.10], [1, 0.22]
    ];
    ctx.beginPath();
    ctx.moveTo(0, h * 0.35);
    farPeaks.forEach(([px, py]) => ctx.lineTo(px * w, py * h));
    ctx.lineTo(w, h * 0.35);
    ctx.closePath();
    const farGrad = ctx.createLinearGradient(0, h * 0.06, 0, h * 0.35);
    farGrad.addColorStop(0, '#d8f0ff');
    farGrad.addColorStop(0.45, '#5b8fb3');
    farGrad.addColorStop(1, '#193d59');
    ctx.fillStyle = farGrad;
    ctx.fill();

    // 3. Midground Jagged Peaks & Snow Caps
    const midPeaks = [
      [0, 0.30], [0.12, 0.16], [0.23, 0.25], [0.35, 0.13], [0.46, 0.24],
      [0.58, 0.14], [0.69, 0.26], [0.81, 0.15], [0.93, 0.23], [1, 0.28]
    ];
    ctx.beginPath();
    ctx.moveTo(0, h * 0.38);
    midPeaks.forEach(([px, py]) => ctx.lineTo(px * w, py * h));
    ctx.lineTo(w, h * 0.38);
    ctx.closePath();
    const midGrad = ctx.createLinearGradient(0, h * 0.13, 0, h * 0.38);
    midGrad.addColorStop(0, '#e6f6ff');
    midGrad.addColorStop(0.4, '#3e6e91');
    midGrad.addColorStop(1, '#102b42');
    ctx.fillStyle = midGrad;
    ctx.fill();

    // 4. Sweeping Glaciers flowing down from mountain valleys
    const drawGlacier = (pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
      }
      ctx.closePath();
      const gGrad = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.72);
      gGrad.addColorStop(0, 'rgba(224, 244, 255, 0.55)');
      gGrad.addColorStop(0.6, 'rgba(125, 211, 252, 0.28)');
      gGrad.addColorStop(1, 'rgba(56, 189, 248, 0.08)');
      ctx.fillStyle = gGrad;
      ctx.fill();
    };
    drawGlacier([[0.18, 0.22], [0.27, 0.22], [0.36, 0.55], [0.16, 0.58]]);
    drawGlacier([[0.66, 0.20], [0.76, 0.21], [0.84, 0.54], [0.63, 0.50]]);

    // 5. Frozen Icefield Plateau & Contour Rings
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.09)';
    ctx.lineWidth = 1.5;
    for (let r = 80; r < Math.max(w, h); r += 95) {
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.56, r * 1.25, r * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Snow-Covered Cliffs flanking left & right edges
    const drawCliff = (pts, isLeft) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
      }
      ctx.closePath();
      const cGrad = ctx.createLinearGradient(isLeft ? 0 : w * 0.85, 0, isLeft ? w * 0.16 : w, 0);
      cGrad.addColorStop(0, '#0a1c2b');
      cGrad.addColorStop(1, '#1b3e59');
      ctx.fillStyle = cGrad;
      ctx.fill();

      // Snow cap on cliff rim
      ctx.strokeStyle = 'rgba(226, 244, 255, 0.72)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pts[1][0] * w, pts[1][1] * h);
      for (let i = 2; i < pts.length - 1; i++) {
        ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
      }
      ctx.stroke();
    };
    drawCliff([[0, 0.28], [0.09, 0.34], [0.07, 0.58], [0.11, 0.82], [0.05, 1], [0, 1]], true);
    drawCliff([[1, 0.26], [0.90, 0.35], [0.93, 0.60], [0.88, 0.84], [0.95, 1], [1, 1]], false);

    // Stationary Glacial Obstacles (Ice Boulders & Outcrops)
    const obstacles = [
      { nx: 0.24, ny: 0.62, r: 16 },
      { nx: 0.72, ny: 0.44, r: 18 },
      { nx: 0.56, ny: 0.76, r: 14 }
    ];
    obstacles.forEach((ob) => {
      const ox = ob.nx * w;
      const oy = ob.ny * h;
      ctx.fillStyle = '#1e3a52';
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox - ob.r, oy + ob.r * 0.6);
      ctx.lineTo(ox - ob.r * 0.4, oy - ob.r * 0.8);
      ctx.lineTo(ox + ob.r * 0.5, oy - ob.r * 0.6);
      ctx.lineTo(ox + ob.r, oy + ob.r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });

    // Continuously Moving Shearing Snow Cornices
    state.cornices.forEach((c) => {
      const cx = c.nx * w;
      const cy = c.ny * h;
      const cw = c.w * w;

      // Shearing snow-plume trail
      ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.4, cy + 4);
      ctx.lineTo(cx + cw * 0.2, cy + 4);
      ctx.lineTo(cx - cw * 0.1, cy + 42);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(226, 244, 255, 0.88)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.5, cy);
      ctx.quadraticCurveTo(cx, cy + 14, cx + cw * 0.5, cy);
      ctx.lineTo(cx + cw * 0.35, cy - 8);
      ctx.lineTo(cx - cw * 0.35, cy - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });

    // Dangerous Icy Surroundings: Jagged Icicles along cliff edges
    ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
    for (let i = 0; i < 6; i++) {
      const iy = h * (0.36 + i * 0.09);
      // Left cliff icicles
      ctx.beginPath();
      ctx.moveTo(w * 0.08, iy);
      ctx.lineTo(w * 0.095, iy + 14);
      ctx.lineTo(w * 0.105, iy);
      ctx.closePath();
      ctx.fill();
      // Right cliff icicles
      ctx.beginPath();
      ctx.moveTo(w * 0.90, iy);
      ctx.lineTo(w * 0.91, iy + 14);
      ctx.lineTo(w * 0.92, iy);
      ctx.closePath();
      ctx.fill();
    }

    // 7. Crevasses & Crystalline Ice Bridges
    state.crevasses.forEach((c) => {
      const cx = c.nx * w;
      const cy = c.ny * h;
      const len = c.w * w;
      const dx = Math.cos(c.ang) * len * 0.5;
      const dy = Math.sin(c.ang) * len * 0.5;

      // Deep crevasse chasm
      ctx.strokeStyle = 'rgba(3, 10, 18, 0.88)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy);
      ctx.lineTo(cx + dx, cy + dy);
      ctx.stroke();

      // Ice rim
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - dx, cy - dy - 4);
      ctx.lineTo(cx + dx, cy + dy - 4);
      ctx.stroke();

      // Ice Bridge only forms when opposite polarity blocks are paired (+ / - or - / +)
      const oppositePolarity = state.polA !== state.polB;
      const nx = -Math.sin(c.ang);
      const ny = Math.cos(c.ang);

      if (oppositePolarity) {
        ctx.strokeStyle = 'rgba(224, 244, 255, 0.85)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(cx - nx * 14, cy - ny * 14);
        ctx.quadraticCurveTo(cx + 3, cy - 6, cx + nx * 14, cy + ny * 14);
        ctx.stroke();

        // Crevasse-Bridge Dual-Motor Conduit
        const vA = (state.dials.voltage / 100) * 240;
        const vB = 240 - vA;
        const isBalanced = Math.abs(vA - vB) <= 24;
        ctx.strokeStyle = isBalanced
          ? 'rgba(56, 189, 248, 0.92)'
          : 'rgba(245, 158, 11, 0.85)';
        ctx.lineWidth = isBalanced ? 3.5 : 2;
        ctx.beginPath();
        ctx.moveTo(cx - nx * 14, cy - ny * 14);
        ctx.quadraticCurveTo(cx + 3, cy - 6, cx + nx * 14, cy + ny * 14);
        ctx.stroke();

        // Visual confirmation badge when electrical connection creates a stable bridge
        if (isBalanced) {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
          ctx.beginPath();
          ctx.arc(cx, cy - 4, 22, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#34d399';
          ctx.font = 'bold 9px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('BRIDGE STABLE ✓', cx, cy - 18);
        } else {
          ctx.fillStyle = '#f59e0b';
          ctx.font = 'bold 9px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('⚠ VOLTAGE IMBALANCE', cx, cy - 18);
        }
      } else {
        ctx.fillStyle = '#f87171';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ POLARITY MISMATCH', cx, cy - 18);

        if (Math.random() < 0.25) {
          // Same-polarity repulsion spark over open crevasse
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx - 4, cy - 4);
          ctx.lineTo(cx + (Math.random() - 0.5) * 18, cy + (Math.random() - 0.5) * 18);
          ctx.stroke();
        }
      }
    });
  }

  // 2D Icefield Rendering
  function render(ts) {
    const dt = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;

    simulate(dt);
    accum += dt;
    if (accum > 0.12) {
      updateHUD();
      accum = 0;
    }

    const w = canvas.width;
    const h = canvas.height;
    const weather = WEATHERS[state.weatherIdx];

    drawAlpineEnvironment(w, h, weather);

    // Power conduits from Core to structures
    const core = state.structures[0];
    if (core) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 2;
      state.structures.slice(1).forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(core.nx * w, core.ny * h);
        ctx.lineTo(s.nx * w, s.ny * h);
        ctx.stroke();
      });
    }

    // Draw Structures
    state.structures.forEach((s) => {
      const sx = s.nx * w;
      const sy = s.ny * h;
      const isSelected = s.id === state.selectedId;

      if (isSelected) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 26, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (s.hitFlash) {
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sx, sy, 23, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Base pad
      ctx.fillStyle = '#0b1e30';
      ctx.strokeStyle = s.hp > 25 ? '#7dd3fc' : '#f87171';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Icon glyph
      ctx.fillStyle = '#e2f1f8';
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const glyph =
        s.type === 'core' ? 'CORE' :
        s.type === 'relay' ? 'RLY' :
        s.type === 'turbine' ? 'WND' :
        s.type === 'heater' ? 'HTR' : 'DRL';
      ctx.fillText(glyph, sx, sy);

      // Level pips
      ctx.fillStyle = '#f59e0b';
      for (let i = 0; i < s.level; i++) {
        ctx.fillRect(sx - 10 + i * 6, sy + 22, 4, 3);
      }
    });

    // Snow Particles
    ctx.fillStyle = 'rgba(226, 241, 248, 0.72)';
    const activeSnow = Math.min(state.particles.length, weather.snow);
    for (let i = 0; i < activeSnow; i++) {
      const p = state.particles[i];
      p.x += p.drift * weather.wind;
      p.y += p.speed * (1 + weather.wind * 0.4);
      if (p.x > w) p.x = 0;
      if (p.y > h) p.y = 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();
