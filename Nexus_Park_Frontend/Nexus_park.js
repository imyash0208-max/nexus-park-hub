if (window.__NEXUS_PARK_INITIALIZED__) {
  console.warn("Smart_park.js already initialized — skipping duplicate load.");
} else {
  window.__NEXUS_PARK_INITIALIZED__ = true;

  (() => {
    /* =========================================================
       1. CYBER PARTICLE FIELD
       ========================================================= */
    const canvas = document.getElementById("cyber-particles");
    const ctx = canvas.getContext("2d");
    let particles = [];

    function initParticles() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = Math.min(110, Math.floor((canvas.width * canvas.height) / 14000));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.6 + 0.4,
        a: Math.random() * 0.55 + 0.15,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18
      }));
    }

    function drawParticles() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x = (p.x + p.vx + canvas.width) % canvas.width;
        p.y = (p.y + p.vy + canvas.height) % canvas.height;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(56, 189, 248, ${p.a})`;
        ctx.fill();
      }
      requestAnimationFrame(drawParticles);
    }

    window.addEventListener("resize", initParticles);
    initParticles();
    drawParticles();

    /* =========================================================
       2. LIVE CLOCK & BACKEND HUB TELEMETRY (PHASE 5)
       ========================================================= */
    const API_BASE =
      window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
        ? "http://localhost:3000/hub"
        : `${window.location.origin}/hub`;

    const clockEl = document.getElementById("liveClock");
    function updateClock() {
      const now = new Date();
      clockEl.textContent = now.toTimeString().slice(0, 8);
    }
    setInterval(updateClock, 1000);
    updateClock();

    let vehicles = [];
    let estop = false;
    let totalCapacity = 15;
    let isScanning = false;
    let isExiting = false;

    const slotsAvailEl = document.getElementById("slotsAvailVal");
    const parkedEl = document.getElementById("parkedVal");
    const loadBadgeEl = document.getElementById("loadBadge");
    const slotBadgeEl = document.getElementById("slotBadge");
    const statusDotEl = document.getElementById("statusDot");
    const statusTextEl = document.getElementById("statusText");
    const registryBody = document.getElementById("registryBody");
    const searchInput = document.getElementById("searchInput");
    const estopBtn = document.getElementById("estopBtn");
    const simScanBtn = document.getElementById("simScanBtn");
    const simExitBtn = document.getElementById("simExitBtn");

    // In-dashboard HUD Toast banner (replaces browser alert())
    const hudToast = document.createElement("div");
    hudToast.className = "hud-toast";
    document.body.appendChild(hudToast);
    let toastTimer = null;

    function showHudFeedback(message, type = "info") {
      clearTimeout(toastTimer);
      const prefix = type === "error" ? "⚠ REJECTED:" : type === "success" ? "✓ NODE_04:" : "ℹ HUB:";
      hudToast.textContent = `${prefix} ${message}`;
      hudToast.className = `hud-toast ${type} visible`;
      toastTimer = setTimeout(() => {
        hudToast.classList.remove("visible");
      }, 3600);
    }

    const sampleVehicles = [
      { prefix: "DL 01 CX", model: "Tata Nexon EV • Compact SUV", owner: "Aarav Sharma" },
      { prefix: "UP 14 BT", model: "Hyundai Ioniq 5 • Crossover", owner: "Meera Verma" },
      { prefix: "DL 08 AK", model: "Honda City • Sedan", owner: "Rohan Malhotra" },
      { prefix: "HR 26 DQ", model: "MG ZS EV • Electric SUV", owner: "Kabir Singh" },
      { prefix: "DL 03 MN", model: "Maruti Brezza • SUV", owner: "Priya Nair" }
    ];

    function setConnectionStatus(online) {
      if (statusDotEl) {
        statusDotEl.classList.toggle("offline", !online);
      }
      if (statusTextEl) {
        if (!online) {
          statusTextEl.textContent = "Backend Offline";
        } else {
          statusTextEl.textContent = estop ? "Hub Locked (E-STOP)" : "Node Online";
        }
      }
    }

    function updateEstopUI() {
      estopBtn.classList.toggle("active", estop);
      estopBtn.textContent = estop ? "E-STOP ACTIVE" : "E-STOP";
      simScanBtn.disabled = estop || isScanning;
      simExitBtn.disabled = estop || isExiting || vehicles.length === 0;
    }

    // Plate/name/driver come from a public API, so never inject them as raw HTML
    const esc = (value) =>
      String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

    function renderRegistry(hubStats) {
      if (hubStats) {
        totalCapacity = hubStats.totalCapacity;
        parkedEl.textContent = hubStats.activeCount;
        slotsAvailEl.textContent = hubStats.availableSlots;
        loadBadgeEl.textContent = `${hubStats.occupancyPercentage}% FULL`;
        slotBadgeEl.textContent = hubStats.availableSlots > 0 ? "OPEN" : "FULL";
        estop = hubStats.operationalStatus === "ESTOP";
        updateEstopUI();
        setConnectionStatus(true);
      }

      if (vehicles.length === 0) {
        const emptyMsg = searchInput.value.trim()
          ? "No matching active vehicles found..."
          : "Awaiting Edge-AI Gate trigger...";
        registryBody.innerHTML = `<tr><td colspan="5" class="empty-state">${emptyMsg}</td></tr>`;
        return;
      }

      registryBody.innerHTML = vehicles
        .map((v) => {
          const isEv = /ev|ioniq|electric/i.test(v.vehicleName);
          const formattedTime = new Date(v.entryTime).toTimeString().slice(0, 8);
          return `
          <tr>
            <td><span class="plate-tag">${esc(v.plate)}</span>${isEv ? '<span class="ev-pill">EV</span>' : ""}</td>
            <td>${esc(v.vehicleName)} <span style="opacity:0.7;font-size:0.8em;">(Bay ${esc(v.bayNumber)})</span></td>
            <td>${esc(v.driverName)}</td>
            <td>${formattedTime}</td>
            <td><button type="button" class="btn-release" data-id="${esc(v._id)}" ${estop ? "disabled" : ""}>Release Bay</button></td>
          </tr>`;
        })
        .join("");
    }

    async function syncDashboardState() {
      try {
        const query = encodeURIComponent(searchInput.value.trim());
        const url = query ? `${API_BASE}/state?search=${query}` : `${API_BASE}/state`;
        const res = await fetch(url);
        const data = await res.json();

        if (!res.ok || !data.success) {
          setConnectionStatus(false);
          showHudFeedback(data.message || "Failed to sync hub state.", "error");
          return;
        }

        vehicles = data.vehicles || [];
        renderRegistry(data.hub);
      } catch (err) {
        setConnectionStatus(false);
        registryBody.innerHTML = `<tr><td colspan="5" class="empty-state">Backend offline (start Node server on port 3000)</td></tr>`;
      }
    }

    simScanBtn.addEventListener("click", async () => {
      if (estop) {
        showHudFeedback("Gate locked while E-STOP is active.", "error");
        return;
      }
      if (isScanning) return;

      isScanning = true;
      simScanBtn.disabled = true;

      const sample = sampleVehicles[Math.floor(Math.random() * sampleVehicles.length)];
      const suffix = Math.floor(1000 + Math.random() * 9000);
      const plate = `${sample.prefix} ${suffix}`;

      try {
        const res = await fetch(`${API_BASE}/entry`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            plate,
            vehicleName: sample.model,
            driverName: sample.owner
          })
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          showHudFeedback(data.message || "Gate entry rejected.", "error");
        } else {
          const bay = data.session?.bayNumber ?? "";
          showHudFeedback(`${plate} verified → Assigned Bay ${bay}`, "success");
          await syncDashboardState();
        }
      } catch (err) {
        setConnectionStatus(false);
        showHudFeedback("Could not reach backend server.", "error");
      } finally {
        isScanning = false;
        simScanBtn.disabled = estop;
      }
    });

    async function releaseVehicleById(sessionId) {
      if (estop) {
        showHudFeedback("Exit blocked while E-STOP is active.", "error");
        return;
      }
      if (!sessionId || isExiting) return;

      isExiting = true;
      simExitBtn.disabled = true;

      try {
        const res = await fetch(`${API_BASE}/exit/${sessionId}`, {
          method: "PATCH"
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          showHudFeedback(data.message || "Failed to process vehicle exit.", "error");
        } else {
          const exitedPlate = data.session?.plate || "Vehicle";
          showHudFeedback(`${exitedPlate} cleared exit gate`, "success");
          await syncDashboardState();
        }
      } catch (err) {
        setConnectionStatus(false);
        showHudFeedback("Could not reach backend server.", "error");
      } finally {
        isExiting = false;
        simExitBtn.disabled = estop || vehicles.length === 0;
      }
    }

    simExitBtn.addEventListener("click", async () => {
      if (estop || vehicles.length === 0) return;
      const latestVehicle = vehicles[vehicles.length - 1];
      await releaseVehicleById(latestVehicle._id);
    });

    registryBody.addEventListener("click", async (e) => {
      const btn = e.target.closest(".btn-release");
      if (!btn || estop) return;
      const sessionId = btn.dataset.id;
      await releaseVehicleById(sessionId);
    });

    let searchDebounce = null;
    searchInput.addEventListener("input", () => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(syncDashboardState, 200);
    });

    estopBtn.addEventListener("click", async () => {
      try {
        estopBtn.disabled = true;
        const res = await fetch(`${API_BASE}/estop`, {
          method: "PATCH"
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          showHudFeedback(data.message || "Failed to toggle E-STOP.", "error");
        } else {
          await syncDashboardState();
          showHudFeedback(
            estop ? "EMERGENCY STOP ENGAGED — All gates locked" : "E-STOP released — Hub operational",
            estop ? "error" : "success"
          );
        }
      } catch (err) {
        setConnectionStatus(false);
        showHudFeedback("Could not reach backend server.", "error");
      } finally {
        estopBtn.disabled = false;
      }
    });

    // Initial hydration on load
    syncDashboardState();

    // Live refresh: shows entries made by the ESP32 gate without reloading
    let isPolling = false;
    setInterval(async () => {
      if (isPolling || document.hidden) return;
      isPolling = true;
      await syncDashboardState();
      isPolling = false;
    }, 2000);

    /* =========================================================
       3. 3D TILT HOVER ON DASHBOARD CARDS
       ========================================================= */
    document.querySelectorAll(".tilt-card").forEach((card) => {
      card.addEventListener("mousemove", (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(1000px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg)`;
      });
      card.addEventListener("mouseleave", () => {
        card.style.transform = "perspective(1000px) rotateX(0deg) rotateY(0deg)";
      });
    });

    /* =========================================================
       4. HORIZONTAL SLIDING + SLIDE-SCOPED AUTO-FLIPPING CORE
       ========================================================= */
    const viewport = document.getElementById("horizontalViewport");
    const navDashBtn = document.getElementById("navDashBtn");
    const navCoreBtn = document.getElementById("navCoreBtn");
    const flipContainer = document.getElementById("holoFlipContainer");
    const lockStatusPill = document.getElementById("lockStatusPill");

    let activeSlide = 0;
    let coreAngle = 0;
    let isHovered = false;
    let dragMode = null;
    let startX = 0;
    let startAngle = 0;
    let wheelCooldown = false;

    function setCoreRotation(deg, animate = true) {
      coreAngle = ((deg % 360) + 360) % 360;
      flipContainer.classList.toggle("dragging", !animate);
      flipContainer.style.transform = `rotateY(${coreAngle}deg)`;
      const flipped = coreAngle > 90 && coreAngle < 270;
      flipContainer.classList.toggle("is-flipped", flipped);
    }

    function toggleCoreFlip() {
      const next = coreAngle > 90 && coreAngle < 270 ? 0 : 180;
      setCoreRotation(next, true);
    }

    function goToSlide(index) {
      activeSlide = Math.max(0, Math.min(1, index));
      viewport.classList.remove("dragging");
      viewport.style.transform = `translateX(-${activeSlide * 100}vw)`;
      navDashBtn.classList.toggle("active", activeSlide === 0);
      navCoreBtn.classList.toggle("active", activeSlide === 1);

      if (activeSlide === 0) {
        setCoreRotation(0, true);
      }
    }

    function updateHoverLockState(locked) {
      isHovered = locked;
      flipContainer.classList.toggle("is-locked", locked && activeSlide === 1);
      if (lockStatusPill) {
        lockStatusPill.classList.toggle("locked", locked);
        lockStatusPill.textContent = locked ? "LOCKED ON HOVER" : "AUTO-FLIP: ACTIVE";
      }
    }

    flipContainer.addEventListener("pointerenter", () => updateHoverLockState(true));
    flipContainer.addEventListener("pointerleave", () => updateHoverLockState(false));

    setInterval(() => {
      if (activeSlide !== 1 || isHovered || dragMode !== null) return;
      toggleCoreFlip();
    }, 2600);

    document.getElementById("headerFlipBtn").addEventListener("click", () => {
      goToSlide(1);
      setCoreRotation(180, true);
    });

    document.getElementById("stageFlipBtn").addEventListener("click", toggleCoreFlip);
    document.getElementById("backToDashBtn").addEventListener("click", () => goToSlide(0));
    navDashBtn.addEventListener("click", () => goToSlide(0));
    navCoreBtn.addEventListener("click", () => goToSlide(1));

    window.addEventListener("pointerdown", (e) => {
      if (e.target.closest("a, button, input, .table-wrap")) return;
      startX = e.clientX;

      if (activeSlide === 0) {
        dragMode = "slide";
        viewport.classList.add("dragging");
      } else {
        const rect = flipContainer.getBoundingClientRect();
        const insideCore =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom;

        if (insideCore) {
          dragMode = "rotate";
          startAngle = coreAngle;
        } else {
          dragMode = "slide";
          viewport.classList.add("dragging");
        }
      }
    });

    window.addEventListener("pointermove", (e) => {
      if (!dragMode) return;
      const dx = e.clientX - startX;

      if (dragMode === "slide") {
        const basePx = -activeSlide * window.innerWidth;
        const clampedPx = Math.max(-window.innerWidth, Math.min(0, basePx + dx));
        viewport.style.transform = `translateX(${clampedPx}px)`;
      } else if (dragMode === "rotate") {
        setCoreRotation(startAngle + dx * 0.45, false);
      }
    });

    window.addEventListener("pointerup", (e) => {
      if (!dragMode) return;
      const dx = e.clientX - startX;

      if (dragMode === "slide") {
        if (activeSlide === 0 && dx < -70) {
          goToSlide(1);
        } else if (activeSlide === 1 && dx > 70) {
          goToSlide(0);
        } else {
          goToSlide(activeSlide);
        }
      } else if (dragMode === "rotate") {
        const snap = coreAngle > 90 && coreAngle < 270 ? 180 : 0;
        setCoreRotation(snap, true);
      }

      dragMode = null;
    });

    window.addEventListener(
      "wheel",
      (e) => {
        if (e.target.closest(".table-wrap, a")) return;

        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 18) {
          e.preventDefault();
          if (wheelCooldown) return;
          wheelCooldown = true;
          setTimeout(() => (wheelCooldown = false), 320);

          if (e.deltaX > 0 && activeSlide === 0) {
            goToSlide(1);
          } else if (e.deltaX < 0 && activeSlide === 1) {
            goToSlide(0);
          }
          return;
        }

        if (activeSlide === 1 && Math.abs(e.deltaY) > 10 && !isHovered) {
          e.preventDefault();
          setCoreRotation(coreAngle + e.deltaY * 0.25, false);
        }
      },
      { passive: false }
    );

    window.addEventListener("keydown", (e) => {
      if (document.activeElement === searchInput) return;
      if (e.key === "ArrowRight") goToSlide(1);
      if (e.key === "ArrowLeft") goToSlide(0);
    });
  })();

  /* =========================================================
     5. SIDEBAR CONTROLS
     ========================================================= */
  const sidebarToggle = document.getElementById("sidebar-toggle");
  const nexusSidebar = document.getElementById("nexus-sidebar");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const myProjectLink = document.getElementById("my-project-link");

  function toggleNexusSidebar(forceState) {
    const isOpen =
      typeof forceState === "boolean"
        ? forceState
        : !nexusSidebar.classList.contains("open");

    nexusSidebar.classList.toggle("open", isOpen);
    sidebarToggle.classList.toggle("open", isOpen);
    sidebarBackdrop.classList.toggle("open", isOpen);
  }

  if (sidebarToggle && nexusSidebar && sidebarBackdrop) {
    sidebarToggle.addEventListener("click", () => toggleNexusSidebar());
    sidebarBackdrop.addEventListener("click", () => toggleNexusSidebar(false));

    if (myProjectLink) {
      myProjectLink.addEventListener("click", () => {
        toggleNexusSidebar(false);
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nexusSidebar.classList.contains("open")) {
        toggleNexusSidebar(false);
      }
    });
  }

  /* =========================================================
     6. CYBER SURFER MINI-GAME MODAL (FAIR PROGRESSIVE DIFFICULTY)
     ========================================================= */
  (function () {
    const canvas = document.getElementById("surferCanvas");
    const modal = document.getElementById("surferModal");
    const openBtn = document.getElementById("openSurferBtn");
    const closeBtn = document.getElementById("closeSurferBtn");
    if (!canvas || !modal) return;

    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;

    const horizonY = 150;
    const playerZ = 0.88;

    const BASE_SPEED = 0.012;
    const MAX_SPEED = 0.032;

    let isModalOpen = false;
    let isStarted = false;
    let isGameOver = false;
    let score = 0;
    let coins = 0;
    let level = 1;
    let highScore = Number(localStorage.getItem("cyberSurferHigh") || 0);
    let speed = BASE_SPEED;
    let frameCount = 0;
    let spawnTimer = 0;
    let trackOffset = 0;

    const player = {
      lane: 0,
      visualLane: 0,
      yOffset: 0,
      vy: 0,
      isJumping: false,
      isSliding: false,
      slideTimer: 0
    };

    let entities = [];

    function openGameModal() {
      if (typeof toggleNexusSidebar === "function") {
        toggleNexusSidebar(false);
      }
      modal.classList.add("active");
      isModalOpen = true;
    }

    function closeGameModal() {
      modal.classList.remove("active");
      isModalOpen = false;
      isStarted = false;
    }

    if (openBtn) openBtn.addEventListener("click", openGameModal);
    if (closeBtn) closeBtn.addEventListener("click", closeGameModal);

    function project(lane, z) {
      const scale = 0.15 + z * 0.85;
      const y = horizonY + z * (H - horizonY);
      const laneSpacing = 105 * scale;
      const x = W / 2 + lane * laneSpacing;
      return { x, y, scale };
    }

    function resetGame() {
      entities = [];
      score = 0;
      coins = 0;
      level = 1;
      speed = BASE_SPEED;
      frameCount = 0;
      spawnTimer = 0;
      player.lane = 0;
      player.visualLane = 0;
      player.yOffset = 0;
      player.vy = 0;
      player.isJumping = false;
      player.isSliding = false;
      isGameOver = false;
    }

    function moveLeft() {
      if (player.lane > -1) player.lane--;
    }

    function moveRight() {
      if (player.lane < 1) player.lane++;
    }

    function jump() {
      if (!player.isJumping) {
        player.isJumping = true;
        player.isSliding = false;
        player.vy = 13.8 + Math.min(2.0, (speed - BASE_SPEED) * 80);
      }
    }

    function slide() {
      if (player.isJumping) {
        player.vy = -20;
      }
      player.isSliding = true;
      player.slideTimer = Math.max(26, Math.round(40 - (speed - BASE_SPEED) * 500));
    }

    function handleAction(action) {
      if (!isModalOpen) return;
      if (!isStarted || isGameOver) {
        isStarted = true;
        resetGame();
        return;
      }
      if (action === "LEFT") moveLeft();
      if (action === "RIGHT") moveRight();
      if (action === "UP") jump();
      if (action === "DOWN") slide();
    }

    function spawnWave() {
      const lanes = [-1, 0, 1];
      lanes.sort(() => Math.random() - 0.5);

      const openLane = lanes[0];
      const laneA = lanes[1];
      const laneB = lanes[2];

      const primaryTypes = level >= 2 ? ["BLOCK", "BARRIER", "OVERHEAD"] : ["BARRIER", "OVERHEAD", "BLOCK"];
      const typeA = primaryTypes[Math.floor(Math.random() * primaryTypes.length)];
      entities.push({ lane: laneA, z: 0, type: typeA });

      if (level >= 2 || Math.random() > 0.45) {
        const secondaryTypes = ["BARRIER", "OVERHEAD"];
        const typeB = secondaryTypes[Math.floor(Math.random() * secondaryTypes.length)];
        entities.push({ lane: laneB, z: 0, type: typeB });
      }

      for (let c = 0; c < 3; c++) {
        entities.push({ lane: openLane, z: -c * 0.08, type: "COIN" });
      }
    }

    function update() {
      if (!isModalOpen || !isStarted || isGameOver) return;

      frameCount++;
      const speedRatio = speed / BASE_SPEED;
      score += Math.max(1, Math.floor(speedRatio));
      trackOffset = (trackOffset + speed * 12) % 1;

      level = 1 + Math.floor(score / 500);
      const targetSpeed = Math.min(MAX_SPEED, BASE_SPEED + (score / 1200) * 0.005);
      speed += (targetSpeed - speed) * 0.05;

      const laneLerp = Math.min(0.4, 0.25 + (speed - BASE_SPEED) * 4);
      player.visualLane += (player.lane - player.visualLane) * laneLerp;

      if (player.isJumping) {
        player.yOffset += player.vy;
        player.vy -= 0.85 + (speed - BASE_SPEED) * 14;
        if (player.yOffset <= 0) {
          player.yOffset = 0;
          player.vy = 0;
          player.isJumping = false;
        }
      }

      if (player.isSliding) {
        player.slideTimer--;
        if (player.slideTimer <= 0) {
          player.isSliding = false;
        }
      }

      spawnTimer += speed;
      const spawnDistanceThreshold = Math.max(0.66, 0.92 - (level - 1) * 0.035);
      if (spawnTimer >= spawnDistanceThreshold) {
        spawnTimer = 0;
        spawnWave();
      }

      for (let i = entities.length - 1; i >= 0; i--) {
        const ent = entities[i];
        ent.z += speed;

        const hitWindow = Math.max(0.04, speed * 1.4);
        if (ent.z >= playerZ - hitWindow && ent.z <= playerZ + hitWindow) {
          const sameLane = Math.abs(player.visualLane - ent.lane) < 0.45;

          if (sameLane) {
            if (ent.type === "COIN") {
              coins++;
              score += 25 * level;
              entities.splice(i, 1);
              continue;
            } else if (ent.type === "BARRIER") {
              if (player.yOffset < 30) triggerGameOver();
            } else if (ent.type === "OVERHEAD") {
              if (!player.isSliding) triggerGameOver();
            } else if (ent.type === "BLOCK") {
              triggerGameOver();
            }
          }
        }

        if (ent.z > 1.15) {
          entities.splice(i, 1);
        }
      }
    }

    function triggerGameOver() {
      isGameOver = true;
      if (score > highScore) {
        highScore = score;
        localStorage.setItem("cyberSurferHigh", highScore);
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);

      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, "#090d16");
      skyGrad.addColorStop(1, "#161b22");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, horizonY);

      ctx.strokeStyle = level >= 4 ? "#ff7b72" : level >= 2 ? "#d2a8ff" : "#58a6ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(W, horizonY);
      ctx.stroke();

      ctx.fillStyle = "#11161d";
      ctx.fillRect(0, horizonY, W, H - horizonY);

      const dividers = [-1.5, -0.5, 0.5, 1.5];
      dividers.forEach((d, idx) => {
        const top = project(d, 0);
        const bot = project(d, 1);
        ctx.strokeStyle = idx === 0 || idx === 3 ? "#58a6ff" : "#30363d";
        ctx.lineWidth = idx === 0 || idx === 3 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(bot.x, bot.y);
        ctx.stroke();
      });

      ctx.strokeStyle = "rgba(88, 166, 255, 0.15)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const z = (i + trackOffset) / 8;
        const leftEdge = project(-1.5, z);
        const rightEdge = project(1.5, z);
        ctx.beginPath();
        ctx.moveTo(leftEdge.x, leftEdge.y);
        ctx.lineTo(rightEdge.x, rightEdge.y);
        ctx.stroke();
      }

      entities.sort((a, b) => a.z - b.z);
      entities.filter((e) => e.z < playerZ).forEach(drawEntity);
      drawPlayer();
      entities.filter((e) => e.z >= playerZ).forEach(drawEntity);

      ctx.fillStyle = "#c9d1d9";
      ctx.font = "bold 14px Courier New";
      ctx.textAlign = "left";
      ctx.fillText(`SCORE: ${score}`, 14, 26);
      ctx.fillStyle = "#f2cc60";
      ctx.fillText(`PACKETS: ${coins}`, 14, 46);

      const mult = (speed / BASE_SPEED).toFixed(1);
      ctx.fillStyle = "#8b949e";
      ctx.textAlign = "right";
      ctx.fillText(`BEST: ${highScore}`, W - 14, 26);
      ctx.fillStyle = level >= 4 ? "#ff7b72" : "#58a6ff";
      ctx.fillText(`LVL ${level} • ${mult}x`, W - 14, 46);

      if (!isStarted || isGameOver) {
        ctx.fillStyle = "rgba(13, 17, 23, 0.78)";
        ctx.fillRect(0, 0, W, H);

        ctx.textAlign = "center";
        if (!isStarted) {
          ctx.fillStyle = "#58a6ff";
          ctx.font = "bold 24px Courier New";
          ctx.fillText("CYBER SURFER", W / 2, H / 2 - 20);
          ctx.fillStyle = "#c9d1d9";
          ctx.font = "14px Courier New";
          ctx.fillText("Tap or Press Space to Run", W / 2, H / 2 + 12);
        } else {
          ctx.fillStyle = "#ff7b72";
          ctx.font = "bold 24px Courier New";
          ctx.fillText("SYSTEM CRASH!", W / 2, H / 2 - 28);
          ctx.fillStyle = "#c9d1d9";
          ctx.font = "15px Courier New";
          ctx.fillText(`Final Score: ${score} (LVL ${level})`, W / 2, H / 2 + 4);
          ctx.fillStyle = "#58a6ff";
          ctx.font = "14px Courier New";
          ctx.fillText("Tap or Press Space to Retry", W / 2, H / 2 + 38);
        }
      }
    }

    function drawEntity(ent) {
      if (ent.z < 0) return;
      const p = project(ent.lane, ent.z);

      if (ent.type === "COIN") {
        const r = 12 * p.scale;
        ctx.fillStyle = "#f2cc60";
        ctx.beginPath();
        ctx.arc(p.x, p.y - r - 6 * p.scale, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#d29922";
        ctx.lineWidth = 2 * p.scale;
        ctx.stroke();
      } else if (ent.type === "BARRIER") {
        const w = 68 * p.scale;
        const h = 26 * p.scale;
        ctx.fillStyle = "#ff7b72";
        ctx.fillRect(p.x - w / 2, p.y - h, w, h);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5 * p.scale;
        ctx.strokeRect(p.x - w / 2, p.y - h, w, h);
        if (p.scale > 0.45) {
          ctx.fillStyle = "#ffffff";
          ctx.font = `bold ${Math.round(11 * p.scale)}px Courier New`;
          ctx.textAlign = "center";
          ctx.fillText("▲ JUMP", p.x, p.y - h / 2 + 4 * p.scale);
        }
      } else if (ent.type === "OVERHEAD") {
        const w = 74 * p.scale;
        const h = 34 * p.scale;
        const clearance = 28 * p.scale;
        ctx.fillStyle = "#8b949e";
        ctx.fillRect(p.x - w / 2, p.y - h - clearance, 6 * p.scale, h + clearance);
        ctx.fillRect(p.x + w / 2 - 6 * p.scale, p.y - h - clearance, 6 * p.scale, h + clearance);
        ctx.fillStyle = "#d2a8ff";
        ctx.fillRect(p.x - w / 2, p.y - h - clearance, w, h);
        if (p.scale > 0.45) {
          ctx.fillStyle = "#090d16";
          ctx.font = `bold ${Math.round(11 * p.scale)}px Courier New`;
          ctx.textAlign = "center";
          ctx.fillText("▼ SLIDE", p.x, p.y - clearance - h / 2 + 4 * p.scale);
        }
      } else if (ent.type === "BLOCK") {
        const w = 72 * p.scale;
        const h = 76 * p.scale;
        ctx.fillStyle = "#da3633";
        ctx.fillRect(p.x - w / 2, p.y - h, w, h);
        ctx.fillStyle = "#ff7b72";
        ctx.fillRect(p.x - w / 2 + 6 * p.scale, p.y - h + 8 * p.scale, w - 12 * p.scale, 16 * p.scale);
      }
    }

    function drawPlayer() {
      const p = project(player.visualLane, playerZ);
      const w = 42 * p.scale;
      const h = (player.isSliding ? 24 : 52) * p.scale;
      const yPos = p.y - player.yOffset * p.scale;

      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, w * 0.55, 8 * p.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#58a6ff";
      ctx.fillRect(p.x - w / 2, yPos - h, w, h);

      ctx.fillStyle = "#79c0ff";
      ctx.fillRect(p.x - w * 0.35, yPos - h + 6 * p.scale, w * 0.7, 10 * p.scale);
    }

    function gameLoop() {
      if (isModalOpen) {
        update();
        draw();
      }
      requestAnimationFrame(gameLoop);
    }

    window.addEventListener("keydown", (e) => {
      if (!isModalOpen) return;
      if (e.code === "Escape") {
        closeGameModal();
        return;
      }
      if (["ArrowLeft", "KeyA"].includes(e.code)) {
        e.preventDefault();
        handleAction("LEFT");
      } else if (["ArrowRight", "KeyD"].includes(e.code)) {
        e.preventDefault();
        handleAction("RIGHT");
      } else if (["ArrowUp", "KeyW", "Space"].includes(e.code)) {
        e.preventDefault();
        handleAction("UP");
      } else if (["ArrowDown", "KeyS"].includes(e.code)) {
        e.preventDefault();
        handleAction("DOWN");
      }
    });

    let touchStartX = 0;
    let touchStartY = 0;
    canvas.addEventListener(
      "touchstart",
      (e) => {
        touchStartX = e.changedTouches[0].screenX;
        touchStartY = e.changedTouches[0].screenY;
      },
      { passive: true }
    );
    canvas.addEventListener(
      "touchend",
      (e) => {
        const dx = e.changedTouches[0].screenX - touchStartX;
        const dy = e.changedTouches[0].screenY - touchStartY;
        if (Math.abs(dx) < 20 && Math.abs(dy) < 20) {
          handleAction("UP");
          return;
        }

        if (Math.abs(dx) > Math.abs(dy)) {
          handleAction(dx > 0 ? "RIGHT" : "LEFT");
        } else {
          handleAction(dy > 0 ? "DOWN" : "UP");
        }
      },
      { passive: true }
    );
    canvas.addEventListener("mousedown", () => handleAction("UP"));
    gameLoop();
  })();
}
