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
     2. LIVE CLOCK & HUB TELEMETRY
     ========================================================= */
  const clockEl = document.getElementById("liveClock");
  function updateClock() {
    const now = new Date();
    clockEl.textContent = now.toTimeString().slice(0, 8);
  }
  setInterval(updateClock, 1000);
  updateClock();

  const totalCapacity = 15;
  let vehicles = [];
  let estop = false;

  const slotsAvailEl = document.getElementById("slotsAvailVal");
  const parkedEl = document.getElementById("parkedVal");
  const loadBadgeEl = document.getElementById("loadBadge");
  const slotBadgeEl = document.getElementById("slotBadge");
  const registryBody = document.getElementById("registryBody");
  const searchInput = document.getElementById("searchInput");

  const sampleVehicles = [
    { plate: "DL-01-CX-4821", model: "Tata Nexon EV • Compact SUV", owner: "Aarav Sharma", ev: true },
    { plate: "UP-14-BT-9012", model: "Hyundai Ioniq 5 • Crossover", owner: "Meera Verma", ev: true },
    { plate: "DL-08-AK-3319", model: "Honda City • Sedan", owner: "Rohan Malhotra", ev: false },
    { plate: "HR-26-DQ-7740", model: "MG ZS EV • Electric SUV", owner: "Kabir Singh", ev: true },
    { plate: "DL-03-MN-1194", model: "Maruti Brezza • SUV", owner: "Priya Nair", ev: false }
  ];

  function renderRegistry() {
    const q = searchInput.value.trim().toLowerCase();
    const filtered = vehicles.filter(
      (v) =>
        v.plate.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.owner.toLowerCase().includes(q)
    );

    const parkedCount = vehicles.length;
    const availCount = totalCapacity - parkedCount;
    const pct = Math.round((parkedCount / totalCapacity) * 100);

    parkedEl.textContent = parkedCount;
    slotsAvailEl.textContent = availCount;
    loadBadgeEl.textContent = `${pct}% FULL`;
    slotBadgeEl.textContent = availCount > 0 ? "OPEN" : "FULL";

    if (filtered.length === 0) {
      registryBody.innerHTML = `<tr><td colspan="5" class="empty-state">Awaiting Edge-AI Gate trigger...</td></tr>`;
      return;
    }

    registryBody.innerHTML = filtered
      .map(
        (v, idx) => `
        <tr>
          <td><span class="plate-tag">${v.plate}</span>${v.ev ? '<span class="ev-pill">EV</span>' : ""}</td>
          <td>${v.model}</td>
          <td>${v.owner}</td>
          <td>${v.time}</td>
          <td><button type="button" class="btn-release" data-idx="${idx}">Release Bay</button></td>
        </tr>`
      )
      .join("");
  }

  document.getElementById("simScanBtn").addEventListener("click", () => {
    if (estop || vehicles.length >= totalCapacity) return;
    const sample = sampleVehicles[Math.floor(Math.random() * sampleVehicles.length)];
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const plate = `${sample.plate.slice(0, 9)}${suffix}`;
    vehicles.unshift({
      plate,
      model: sample.model,
      owner: sample.owner,
      ev: sample.ev,
      time: new Date().toTimeString().slice(0, 8)
    });
    renderRegistry();
  });

  document.getElementById("simExitBtn").addEventListener("click", () => {
    if (estop || vehicles.length === 0) return;
    vehicles.pop();
    renderRegistry();
  });

  registryBody.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-release");
    if (!btn || estop) return;
    const idx = Number(btn.dataset.idx);
    vehicles.splice(idx, 1);
    renderRegistry();
  });

  searchInput.addEventListener("input", renderRegistry);

  const estopBtn = document.getElementById("estopBtn");
  estopBtn.addEventListener("click", () => {
    estop = !estop;
    estopBtn.classList.toggle("active", estop);
    estopBtn.textContent = estop ? "E-STOP ACTIVE" : "E-STOP";
  });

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
        - Slide 01 (Hub Dashboard): Only Logo (0°) is shown
        - Slide 02 (3D Core & Architect): Auto-flips quickly (2.6s)
          between Logo & Credentials, locking when hovered
     ========================================================= */
  const viewport = document.getElementById("horizontalViewport");
  const navDashBtn = document.getElementById("navDashBtn");
  const navCoreBtn = document.getElementById("navCoreBtn");
  const flipContainer = document.getElementById("holoFlipContainer");
  const lockStatusPill = document.getElementById("lockStatusPill");

  let activeSlide = 0; // 0 = Hub Dashboard (Logo Only), 1 = 3D Core & Architect (Auto-Flipping)
  let coreAngle = 0;   // 0 = Central 3D Globe (Front), 180 = Credentials (Back)
  let isHovered = false;
  let dragMode = null; // "slide" | "rotate"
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

    // On Slide 01 (Hub Dashboard), lock strictly to the Logo (0°)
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

  // Lock whichever face (Globe or Credentials) is currently showing when hovered on Slide 02
  flipContainer.addEventListener("pointerenter", () => updateHoverLockState(true));
  flipContainer.addEventListener("pointerleave", () => updateHoverLockState(false));

  // Brisk 2.6s auto-flip exclusively when on Slide 02 (02 • 3D CORE & ARCHITECT)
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

  // Unified Pointer Drag:
  // - Slide 01 (Hub Dashboard): Dragging horizontally slides cleanly to Slide 02
  // - Slide 02 (3D Core & Architect): Dragging inside the core rotates Globe <-> Credentials; dragging edges slides back to Slide 01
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

  // Trackpad Horizontal Swipe (deltaX) & Mouse Wheel Support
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

  // Keyboard Left / Right Arrow Support
  window.addEventListener("keydown", (e) => {
    if (document.activeElement === searchInput) return;
    if (e.key === "ArrowRight") goToSlide(1);
    if (e.key === "ArrowLeft") goToSlide(0);
  });
})();

const sidebarToggle = document.getElementById('sidebar-toggle');
const nexusSidebar = document.getElementById('nexus-sidebar');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const myProjectLink = document.getElementById('my-project-link');

function toggleNexusSidebar(forceState) {
  const isOpen = typeof forceState === 'boolean'
    ? forceState
    : !nexusSidebar.classList.contains('open');

  nexusSidebar.classList.toggle('open', isOpen);
  sidebarToggle.classList.toggle('open', isOpen);
  sidebarBackdrop.classList.toggle('open', isOpen);
}

if (sidebarToggle && nexusSidebar && sidebarBackdrop) {
  sidebarToggle.addEventListener('click', () => toggleNexusSidebar());
  sidebarBackdrop.addEventListener('click', () => toggleNexusSidebar(false));

  if (myProjectLink) {
    myProjectLink.addEventListener('click', () => {
      toggleNexusSidebar(false);
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nexusSidebar.classList.contains('open')) {
      toggleNexusSidebar(false);
    }
  });
}


