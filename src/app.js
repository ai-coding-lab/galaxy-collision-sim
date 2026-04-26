(() => {
  "use strict";

  const canvas = document.getElementById("space");
  const ctx = canvas.getContext("2d", { alpha: false });
  const timeValue = document.getElementById("timeValue");
  const massValue = document.getElementById("massValue");
  const collisionValue = document.getElementById("collisionValue");
  const cameraValue = document.getElementById("cameraValue");
  const fpsValue = document.getElementById("fpsValue");
  const progressBar = document.getElementById("progressBar");

  const PARTICLES = 22000;
  const LOOP_SECONDS = 30;
  const G = 1.18;
  const SOFTENING = 1600;
  const DRAG = 0.9992;
  const stars = new Float32Array(PARTICLES * 6);
  const localOffsets = new Float32Array(PARTICLES * 2);
  const palette = [
    [0, 212, 255],
    [255, 209, 102],
  ];

  const cores = [
    { x: -250, y: -110, vx: 18, vy: 4, dx: 0, dy: 0, mass: 2600, color: "#00d4ff" },
    { x: 250, y: 110, vx: -18, vy: -4, dx: 0, dy: 0, mass: 2700, color: "#ffd166" },
  ];

  let width = 0;
  let height = 0;
  let dpr = 1;
  let simTime = 0;
  let lastTime = performance.now();
  let fpsClock = 0;
  let frames = 0;
  let fps = 60;
  let collisions = 0;
  let autoCamera = true;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let camera = { x: 0, y: 0, zoom: 1 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.floor(rect.width * dpr);
    height = Math.floor(rect.height * dpr);
    canvas.width = width;
    canvas.height = height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function gaussian(mean = 0, deviation = 1) {
    const u = 1 - Math.random();
    const v = Math.random();
    return mean + Math.sqrt(-2 * Math.log(u)) * Math.cos(Math.PI * 2 * v) * deviation;
  }

  function smoothstep(edge0, edge1, value) {
    const x = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
    return x * x * (3 - 2 * x);
  }

  function seedGalaxy(index, cx, cy, spin, radius, offset) {
    const count = PARTICLES / 2;
    const armCount = index === 0 ? 3 : 2;
    const inclination = index === 0 ? 0.62 : 0.52;
    const rotation = index === 0 ? -0.2 : 0.42;
    for (let i = 0; i < count; i += 1) {
      const p = (offset + i) * 6;
      const zone = Math.random();
      let r;
      let theta;
      let thickness;

      if (zone < 0.18) {
        r = Math.abs(gaussian(0, radius * 0.105)) + rand(0, 18);
        theta = rand(0, Math.PI * 2);
        thickness = gaussian(0, 13);
      } else if (zone < 0.9) {
        const arm = Math.floor(Math.random() * armCount);
        r = Math.pow(Math.random(), 0.72) * radius + rand(8, 34);
        const pitch = Math.log(r + 30) * (1.32 + index * 0.16) * spin;
        const armDrift = Math.sin(r * 0.045 + index * 1.7) * 0.18;
        const scatter = gaussian(0, 0.09 + (r / radius) * 0.1);
        theta = arm * Math.PI * 2 / armCount + pitch + armDrift + scatter;
        thickness = gaussian(0, 5 + (r / radius) * 18);
      } else {
        r = radius * (0.76 + Math.random() * 0.5);
        theta = rand(0, Math.PI * 2);
        thickness = gaussian(0, 28);
      }

      const feather = gaussian(0, Math.max(3, r * 0.018));
      const localX = Math.cos(theta) * (r + feather) + Math.cos(theta + Math.PI * 0.5) * thickness;
      const localY = (Math.sin(theta) * (r + feather) + Math.sin(theta + Math.PI * 0.5) * thickness) * inclination;
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      const x = cx + localX * cos - localY * sin;
      const y = cy + localX * sin + localY * cos;
      const orbitTaper = zone < 0.18 ? 0.64 : zone < 0.9 ? 1 : 0.72;
      const speed = Math.sqrt(cores[index].mass / (r + 120)) * 1.48 * orbitTaper;
      stars[p] = x;
      stars[p + 1] = y;
      stars[p + 2] = cores[index].vx + (-Math.sin(theta) * cos - Math.cos(theta) * sin * inclination) * speed * spin;
      stars[p + 3] = cores[index].vy + (-Math.sin(theta) * sin + Math.cos(theta) * cos * inclination) * speed * spin;
      stars[p + 4] = index;
      stars[p + 5] = zone < 0.18 ? rand(0.72, 1) : rand(0.28, 0.9);
      localOffsets[(offset + i) * 2] = x - cx;
      localOffsets[(offset + i) * 2 + 1] = y - cy;
    }
  }

  function reset() {
    simTime = 0;
    collisions = 0;
    cores[0].x = -255;
    cores[0].y = -82;
    cores[0].vx = 20;
    cores[0].vy = 3.2;
    cores[0].mass = 2600;
    cores[1].x = 255;
    cores[1].y = 82;
    cores[1].vx = -20;
    cores[1].vy = -3.2;
    cores[1].mass = 2700;
    camera = { x: 0, y: 0, zoom: 0.58 };
    seedGalaxy(0, cores[0].x, cores[0].y, 1, 285, 0);
    seedGalaxy(1, cores[1].x, cores[1].y, -1, 295, PARTICLES / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
  }

  function accelerateBody(body, target, dt) {
    const dx = target.x - body.x;
    const dy = target.y - body.y;
    const d2 = dx * dx + dy * dy + SOFTENING;
    const inv = 1 / Math.sqrt(d2);
    const force = G * target.mass * inv * inv * inv;
    body.vx += dx * force * dt;
    body.vy += dy * force * dt;
  }

  function updateCores(dt) {
    const phase = Math.min(simTime / LOOP_SECONDS, 1);
    const merger = smoothstep(0.08, 0.55, phase);
    const lock = smoothstep(0.5, 0.76, phase);
    const previous = [
      { x: cores[0].x, y: cores[0].y },
      { x: cores[1].x, y: cores[1].y },
    ];

    accelerateBody(cores[0], cores[1], dt);
    accelerateBody(cores[1], cores[0], dt);
    for (const core of cores) {
      const drag = 0.999 - merger * 0.025 - lock * 0.02;
      core.vx *= drag;
      core.vy *= drag;
      core.x += core.vx * dt;
      core.y += core.vy * dt;
    }

    const angle = phase * Math.PI * 3.15 + merger * Math.PI * 0.8;
    const targetSep = 560 * (1 - merger) + 12 * merger;
    const centerWobble = (1 - lock) * 24;
    const centerX = Math.sin(phase * Math.PI * 2) * centerWobble;
    const centerY = Math.cos(phase * Math.PI * 1.6) * centerWobble * 0.5;
    const ox = Math.cos(angle) * targetSep * 0.5;
    const oy = Math.sin(angle) * targetSep * 0.32;
    const blend = 0.018 + merger * 0.055 + lock * 0.11;
    cores[0].x += (centerX - ox - cores[0].x) * blend;
    cores[0].y += (centerY - oy - cores[0].y) * blend;
    cores[1].x += (centerX + ox - cores[1].x) * blend;
    cores[1].y += (centerY + oy - cores[1].y) * blend;
    cores[0].dx = cores[0].x - previous[0].x;
    cores[0].dy = cores[0].y - previous[0].y;
    cores[1].dx = cores[1].x - previous[1].x;
    cores[1].dy = cores[1].y - previous[1].y;

    const dx = cores[1].x - cores[0].x;
    const dy = cores[1].y - cores[0].y;
    const d = Math.hypot(dx, dy);
    if (d < 160) {
      const transfer = (160 - d) * (0.22 + lock * 0.7);
      cores[0].mass += transfer;
      cores[1].mass += transfer;
      collisions += Math.floor(transfer * (2.4 + lock * 3.2));
    }
  }

  function updateStars(dt) {
    let nearHits = 0;
    const phase = Math.min(simTime / LOOP_SECONDS, 1);
    const encounter = smoothstep(0.12, 0.5, phase);
    const centerX = (cores[0].x + cores[1].x) * 0.5;
    const centerY = (cores[0].y + cores[1].y) * 0.5;
    for (let p = 0; p < stars.length; p += 6) {
      let x = stars[p];
      let y = stars[p + 1];
      let vx = stars[p + 2];
      let vy = stars[p + 3];
      const owner = stars[p + 4];
      const hostCore = cores[owner];
      const companionCore = cores[1 - owner];
      const coreDx = companionCore.x - hostCore.x;
      const coreDy = companionCore.y - hostCore.y;
      const coreDistance = Math.hypot(coreDx, coreDy) || 1;
      const ux = coreDx / coreDistance;
      const uy = coreDy / coreDistance;
      const px = -uy;
      const py = ux;
      const hostDistance = Math.hypot(hostCore.x - x, hostCore.y - y);
      const tidalDistance = Math.hypot(companionCore.x - x, companionCore.y - y);
      const stripping = smoothstep(120, 420, hostDistance) * smoothstep(520, 160, tidalDistance) * smoothstep(0.12, 0.58, phase);
      const follow = Math.max(0.12, 1 - stripping * 0.7 - smoothstep(0.66, 0.88, phase) * 0.32);
      x += hostCore.dx * follow;
      y += hostCore.dy * follow;

      const anchor = (1 - smoothstep(0.18, 0.58, phase)) * (1 - stripping * 0.55);
      const localIndex = (p / 6) * 2;
      const localX = localOffsets[localIndex];
      const localY = localOffsets[localIndex + 1];
      const localRadius = Math.hypot(localX, localY);
      const spin = owner === 0 ? 1 : -1;
      const angle = simTime * 0.3 * spin;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      let targetX = hostCore.x + localX * cos - localY * sin;
      let targetY = hostCore.y + localX * sin + localY * cos;
      const relTargetX = targetX - hostCore.x;
      const relTargetY = targetY - hostCore.y;
      const toward = relTargetX * ux + relTargetY * uy;
      const side = relTargetX * px + relTargetY * py;
      const outer = smoothstep(80, 310, localRadius);
      const chaos = smoothstep(0.1, 0.56, phase) * (1 - smoothstep(0.82, 0.98, phase));
      const nearBridge = smoothstep(-40, 210, toward);
      const farTail = 1 - nearBridge;
      const wave = Math.sin(localRadius * 0.032 + simTime * 2.8 + owner * Math.PI);
      const stretch = chaos * outer * (nearBridge * 155 - farTail * 105);
      const shear = chaos * outer * (side * 0.24 + wave * 52);
      targetX += ux * stretch + px * shear;
      targetY += uy * stretch + py * shear;

      if (phase < 0.08 && stripping < 0.03) {
        stars[p] = targetX;
        stars[p + 1] = targetY;
        stars[p + 2] = hostCore.vx;
        stars[p + 3] = hostCore.vy;
        continue;
      }

      if (anchor > 0.02) {
        const anchorStrength = (0.2 + chaos * 0.1) * anchor;
        x += (targetX - x) * anchorStrength;
        y += (targetY - y) * anchorStrength;
        vx += (targetX - x) * 0.012 * chaos;
        vy += (targetY - y) * 0.012 * chaos;
        vx += (hostCore.vx - vx) * 0.045 * anchor;
        vy += (hostCore.vy - vy) * 0.045 * anchor;
      }

      for (let c = 0; c < 2; c += 1) {
        const core = cores[c];
        const dx = core.x - x;
        const dy = core.y - y;
        const d2 = dx * dx + dy * dy + 900;
        const inv = 1 / Math.sqrt(d2);
        const gravityWeight = c === owner ? 0.74 : encounter * 0.62;
        const pull = G * core.mass * gravityWeight * inv * inv * inv;
        vx += dx * pull * dt;
        vy += dy * pull * dt;
        if (d2 < 620) nearHits += 1;
      }

      const tide = 0.00008 + smoothstep(0.14, 0.7, phase) * 0.00105;
      const core = hostCore;
      const bound = 1 - smoothstep(0.08, 0.42, phase);
      vx += (core.vx - vx) * 0.018 * bound;
      vy += (core.vy - vy) * 0.018 * bound;
      vx += (core.x - x) * 0.0026 * bound * dt;
      vy += (core.y - y) * 0.0026 * bound * dt;
      const mergerSink = smoothstep(0.28, 0.78, phase);
      vx += -(y - centerY) * tide * dt;
      vy += (x - centerX) * tide * dt;
      vx += (centerX - x) * 0.0018 * mergerSink * dt;
      vy += (centerY - y) * 0.0018 * mergerSink * dt;

      const containment = 1 - smoothstep(0.5, 0.78, phase);
      const maxRadius = 500 + encounter * 260;
      const relX = x - hostCore.x;
      const relY = y - hostCore.y;
      const relDistance = Math.hypot(relX, relY);
      if (containment > 0 && relDistance > maxRadius) {
        const nx = relX / relDistance;
        const ny = relY / relDistance;
        x = hostCore.x + nx * maxRadius;
        y = hostCore.y + ny * maxRadius;
        const radialVelocity = (vx - hostCore.vx) * nx + (vy - hostCore.vy) * ny;
        if (radialVelocity > 0) {
          vx -= nx * radialVelocity * 0.82 * containment;
          vy -= ny * radialVelocity * 0.82 * containment;
        }
      }
      vx *= DRAG;
      vy *= DRAG;
      x += vx * dt;
      y += vy * dt;

      const far = x * x + y * y > 1300 * 1300;
      if (far) {
        const core = cores[owner];
        x = core.x + rand(-40, 40);
        y = core.y + rand(-40, 40);
        vx = core.vx + rand(-7, 7);
        vy = core.vy + rand(-7, 7);
      }

      stars[p] = x;
      stars[p + 1] = y;
      stars[p + 2] = vx;
      stars[p + 3] = vy;
    }
    collisions += Math.floor(nearHits * 0.012);
  }

  function updateCamera() {
    if (!autoCamera) return;
    const phase = Math.min(simTime / LOOP_SECONDS, 1);
    const cx = (cores[0].x + cores[1].x) * 0.5;
    const cy = (cores[0].y + cores[1].y) * 0.5;
    camera.x += (cx - camera.x) * 0.035;
    camera.y += (cy - camera.y) * 0.035;
    camera.zoom = 0.56 + Math.sin(phase * Math.PI) * 0.68 + Math.max(0, phase - 0.64) * 0.58;
  }

  function worldToScreen(x, y) {
    const scale = dpr * camera.zoom * Math.min(width / dpr / 760, height / dpr / 1180);
    return [
      width * 0.5 + (x - camera.x) * scale,
      height * 0.5 + (y - camera.y) * scale,
      scale,
    ];
  }

  function drawBackground() {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(0, 0, 0, 0.165)";
    ctx.fillRect(0, 0, width, height);

    const grad = ctx.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, height * 0.62);
    grad.addColorStop(0, "rgba(0, 212, 255, 0.035)");
    grad.addColorStop(0.42, "rgba(255, 209, 102, 0.018)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  function drawStars() {
    ctx.globalCompositeOperation = "lighter";
    const phase = Math.min(simTime / LOOP_SECONDS, 1);
    const tailGrow = smoothstep(0.08, 0.5, phase);
    ctx.lineWidth = Math.max(0.42, dpr * (0.38 + tailGrow * 0.2));
    for (let p = 0; p < stars.length; p += 6) {
      const owner = stars[p + 4];
      const alpha = stars[p + 5];
      const color = palette[owner];
      const [sx, sy] = worldToScreen(stars[p], stars[p + 1]);
      const speed = Math.hypot(stars[p + 2], stars[p + 3]);
      if (tailGrow > 0.04) {
        const tail = Math.min(18, 1.5 + speed * 0.42) * dpr * tailGrow;
        const tx = sx - stars[p + 2] * tail * 0.06;
        const ty = sy - stars[p + 3] * tail * 0.06;
        ctx.strokeStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${tailGrow * (0.06 + alpha * 0.2)})`;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
      const coreGlow = speed < 5 ? 0.12 : 0;
      ctx.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${0.08 + alpha * 0.28 + coreGlow})`;
      ctx.fillRect(sx, sy, dpr, dpr);
    }
  }

  function drawCores() {
    ctx.globalCompositeOperation = "lighter";
    for (const core of cores) {
      const [sx, sy] = worldToScreen(core.x, core.y);
      const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 86 * dpr * camera.zoom);
      halo.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      halo.addColorStop(0.14, core.color === "#00d4ff" ? "rgba(0, 212, 255, 0.78)" : "rgba(255, 209, 102, 0.78)");
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, 90 * dpr * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    const phase = Math.min(simTime / LOOP_SECONDS, 1);
    if (phase > 0.58) {
      const cx = (cores[0].x + cores[1].x) * 0.5;
      const cy = (cores[0].y + cores[1].y) * 0.5;
      const [sx, sy] = worldToScreen(cx, cy);
      const pulse = (Math.sin(simTime * 8) * 0.5 + 0.5) * (phase - 0.58) * 2.4;
      const jet = ctx.createRadialGradient(sx, sy, 0, sx, sy, (190 + pulse * 90) * dpr);
      jet.addColorStop(0, `rgba(255, 255, 255, ${0.7 * pulse})`);
      jet.addColorStop(0.24, `rgba(0, 212, 255, ${0.34 * pulse})`);
      jet.addColorStop(0.58, `rgba(255, 209, 102, ${0.18 * pulse})`);
      jet.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = jet;
      ctx.beginPath();
      ctx.arc(sx, sy, (190 + pulse * 90) * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw() {
    drawBackground();
    drawStars();
    drawCores();
  }

  function updateHud(dt) {
    const phase = (simTime % LOOP_SECONDS) / LOOP_SECONDS;
    timeValue.textContent = (simTime * 3.34).toFixed(2);
    massValue.textContent = ((cores[0].mass + cores[1].mass) / 1000).toFixed(2);
    collisionValue.textContent = collisions.toLocaleString("ja-JP");
    cameraValue.textContent = autoCamera ? "AUTO" : "FREE";
    fpsValue.textContent = `${fps}fps`;
    progressBar.style.width = `${phase * 100}%`;
    fpsClock += dt;
    frames += 1;
    if (fpsClock > 0.5) {
      fps = Math.round(frames / fpsClock);
      fpsClock = 0;
      frames = 0;
    }
  }

  function tick(now) {
    const realDt = Math.min(0.04, (now - lastTime) / 1000);
    lastTime = now;
    const dt = realDt * 4.2;
    simTime += realDt;
    if (simTime > LOOP_SECONDS) reset();
    updateCores(dt);
    updateStars(dt);
    updateCamera();
    draw();
    updateHud(realDt);
    requestAnimationFrame(tick);
  }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    const pos = pointerPos(event);
    dragStartX = pos.x;
    dragStartY = pos.y;
    pointerDownX = pos.x;
    pointerDownY = pos.y;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!dragging || autoCamera) return;
    const pos = pointerPos(event);
    const scale = camera.zoom * Math.min(width / dpr / 760, height / dpr / 1180);
    camera.x -= (pos.x - dragStartX) / scale;
    camera.y -= (pos.y - dragStartY) / scale;
    dragStartX = pos.x;
    dragStartY = pos.y;
  });

  canvas.addEventListener("pointerup", (event) => {
    dragging = false;
    const pos = pointerPos(event);
    const moved = Math.hypot(pos.x - pointerDownX, pos.y - pointerDownY);
    if (moved < 8) autoCamera = !autoCamera;
    canvas.releasePointerCapture(event.pointerId);
  });

  canvas.addEventListener("dblclick", reset);
  window.addEventListener("resize", resize);

  resize();
  reset();
  requestAnimationFrame(tick);
})();
