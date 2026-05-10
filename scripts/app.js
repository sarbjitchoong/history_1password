const CONTENT_PATH = "data/1password-history.json";

const CATEGORY_STYLES = {
  origin: { label: "Origin", color: "#56d8ff", text: "#031224", lane: -0.48 },
  product: { label: "Product", color: "#fffefb", text: "#071426", lane: -0.28 },
  platform: { label: "Platform", color: "#8fffd1", text: "#052019", lane: -0.08 },
  business: { label: "Business", color: "#3b82f6", text: "#ffffff", lane: 0.12 },
  developer: { label: "Developer", color: "#c7b7ff", text: "#140e2f", lane: 0.32 },
  capital: { label: "Scale", color: "#fffefb", text: "#071426", lane: 0.52 },
  passwordless: { label: "Passwordless", color: "#56d8ff", text: "#031224", lane: -0.62 },
  access: { label: "Access", color: "#3b82f6", text: "#ffffff", lane: 0.64 },
  marketplace: { label: "Marketplace", color: "#8fffd1", text: "#052019", lane: -0.2 },
  ecosystem: { label: "Ecosystem", color: "#fffefb", text: "#071426", lane: 0.22 },
  acquisition: { label: "Acquisition", color: "#c7b7ff", text: "#140e2f", lane: -0.42 },
  cloud: { label: "Cloud", color: "#8fffd1", text: "#052019", lane: 0.44 },
  ai: { label: "AI Access", color: "#56d8ff", text: "#031224", lane: 0 }
};

const MAJOR_RAIL_YEARS = new Set([2005, 2018, 2022, 2024, 2026]);

const qs = (selector, root = document) => root.querySelector(selector);
const qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

class OnePasswordChronicle {
  constructor(data) {
    this.data = data;
    this.events = [...data.events].sort((a, b) => a.year - b.year || b.importance - a.importance);
    this.years = [...new Set(this.events.map((event) => event.year))].sort((a, b) => a - b);
    this.eras = data.eras;
    this.activeIndex = 0;
    this.targetIndex = 0;
    this.lastStepAt = 0;
    this.touchStartY = null;
    this.nodes = [];
    this.particles = this.createParticles(210);
    this.pulse = this.createPulseField(28);

    this.canvas = qs("[data-canvas]");
    this.ctx = this.canvas.getContext("2d");
    this.yearNode = qs("[data-year]");
    this.eraLabelNode = qs("[data-era-label]");
    this.categoryNode = qs("[data-category]");
    this.locationNode = qs("[data-location]");
    this.titleNode = qs("[data-title]");
    this.summaryNode = qs("[data-summary]");
    this.detailTitleNode = qs("[data-detail-title]");
    this.detailCopyNode = qs("[data-detail-copy]");
    this.impactNode = qs("[data-impact]");
    this.metricNode = qs("[data-metric]");
    this.yearEventsNode = qs("[data-year-events]");
    this.yearRailNode = qs("[data-year-rail]");
    this.eraStackNode = qs("[data-era-stack]");
    this.sourcesListNode = qs("[data-sources-list]");

    this.handleResize = this.handleResize.bind(this);
    this.handleWheel = this.handleWheel.bind(this);
    this.handleKeydown = this.handleKeydown.bind(this);
    this.animate = this.animate.bind(this);
  }

  init() {
    this.renderSources();
    this.renderEraStack();
    this.renderYearRail();
    this.bindEvents();
    this.resizeCanvas();
    this.goToIndex(0, { immediate: true });
    requestAnimationFrame(this.animate);
  }

  bindEvents() {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("wheel", this.handleWheel, { passive: false });
    window.addEventListener("keydown", this.handleKeydown);
    window.addEventListener("touchstart", (event) => {
      this.touchStartY = event.touches[0]?.clientY ?? null;
    }, { passive: true });
    window.addEventListener("touchend", (event) => {
      if (this.touchStartY === null) return;
      const endY = event.changedTouches[0]?.clientY ?? this.touchStartY;
      const delta = this.touchStartY - endY;
      if (Math.abs(delta) > 34) this.step(delta > 0 ? 1 : -1);
      this.touchStartY = null;
    }, { passive: true });

    qs("[data-prev]").addEventListener("click", () => this.step(-1));
    qs("[data-next]").addEventListener("click", () => this.step(1));

    qsa("[data-open]").forEach((button) => {
      button.addEventListener("click", () => {
        const dialog = qs(`[data-dialog="${button.dataset.open}"]`);
        if (dialog && !dialog.open) dialog.showModal();
      });
    });

    qsa("[data-close]").forEach((button) => {
      button.addEventListener("click", () => button.closest("dialog")?.close());
    });
  }

  handleResize() {
    this.resizeCanvas();
    this.renderYearRail();
  }

  handleWheel(event) {
    if (event.target.closest("dialog")) return;
    event.preventDefault();
    const now = performance.now();
    if (now - this.lastStepAt < 220) return;
    this.step(event.deltaY > 0 ? 1 : -1);
    this.lastStepAt = now;
  }

  handleKeydown(event) {
    if (event.target.closest("dialog")) return;
    if (["ArrowDown", "ArrowRight", "PageDown", " "].includes(event.key)) {
      event.preventDefault();
      this.step(1);
    }
    if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) {
      event.preventDefault();
      this.step(-1);
    }
    if (event.key === "Home") {
      event.preventDefault();
      this.goToIndex(0);
    }
    if (event.key === "End") {
      event.preventDefault();
      this.goToIndex(this.years.length - 1);
    }
  }

  step(direction) {
    this.goToIndex(this.targetIndex + direction);
  }

  goToYear(year, options = {}) {
    const index = this.years.indexOf(year);
    if (index >= 0) this.goToIndex(index, options);
  }

  goToIndex(index, options = {}) {
    this.targetIndex = clamp(index, 0, this.years.length - 1);
    if (options.immediate) this.activeIndex = this.targetIndex;
    this.updateContent();
  }

  get activeYear() {
    return this.years[this.targetIndex];
  }

  get activeEvents() {
    return this.events.filter((event) => event.year === this.activeYear);
  }

  get primaryEvent() {
    return this.activeEvents[0] || this.events[0];
  }

  get activeEra() {
    return this.eras.find((era) => era.id === this.primaryEvent.era) || this.eras[0];
  }

  updateContent() {
    const event = this.primaryEvent;
    const category = CATEGORY_STYLES[event.category] || CATEGORY_STYLES.origin;
    const era = this.activeEra;

    this.yearNode.textContent = String(event.year);
    this.eraLabelNode.textContent = `${era.label} / ${era.range}`;
    this.categoryNode.textContent = category.label;
    this.categoryNode.style.background = category.color;
    this.categoryNode.style.color = category.text;
    this.locationNode.textContent = event.location;
    this.titleNode.textContent = event.title;
    this.summaryNode.textContent = event.summary;
    this.detailTitleNode.textContent = event.title;
    this.detailCopyNode.textContent = event.details;
    this.impactNode.textContent = event.impact;
    this.metricNode.textContent = event.metric;

    this.yearEventsNode.replaceChildren(...this.activeEvents.map((item) => {
      const style = CATEGORY_STYLES[item.category] || CATEGORY_STYLES.origin;
      const li = document.createElement("li");
      li.style.color = style.color;
      const span = document.createElement("span");
      span.textContent = item.title;
      li.append(span);
      return li;
    }));

    qsa(".year-dot", this.yearRailNode).forEach((button) => {
      const active = Number(button.dataset.year) === this.activeYear;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });

    qsa(".era-button", this.eraStackNode).forEach((button) => {
      const active = button.dataset.era === era.id;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
  }

  renderSources() {
    this.sourcesListNode.replaceChildren(...this.data.sources.map((source) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      const reference = document.createElement("span");
      link.href = source.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = source.label;
      reference.textContent = "Official reference";
      item.append(link, reference);
      return item;
    }));
  }

  renderEraStack() {
    this.eraStackNode.replaceChildren(...this.eras.map((era) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "era-button";
      button.dataset.era = era.id;
      button.setAttribute("aria-label", `Jump to ${era.label}`);
      button.innerHTML = `<strong>${era.label}</strong><span>${era.range}</span>`;
      const firstEvent = this.events.find((event) => event.era === era.id);
      button.addEventListener("click", () => this.goToYear(firstEvent.year));
      return button;
    }));
  }

  renderYearRail() {
    const isMobile = window.innerWidth <= 980;
    const positions = this.getRailPositions(isMobile);
    const buttons = this.years.map((year, index) => {
      const pct = positions[index];
      const event = this.events.find((item) => item.year === year);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "year-dot";
      button.dataset.year = String(year);
      button.setAttribute("aria-label", `Jump to ${year}: ${event.title}`);
      button.classList.toggle("is-major", MAJOR_RAIL_YEARS.has(year));
      if (isMobile) button.style.setProperty("--rail-left", `${pct}%`);
      else button.style.top = `${pct}%`;
      const label = document.createElement("span");
      label.textContent = String(year);
      button.append(label);
      button.addEventListener("click", () => this.goToYear(year));
      return button;
    });
    this.yearRailNode.replaceChildren(...buttons);
  }

  getRailPositions(isMobile) {
    const axis = isMobile
      ? this.yearRailNode.getBoundingClientRect().width
      : this.yearRailNode.getBoundingClientRect().height;
    const railSize = Math.max(axis, 1);
    const inset = isMobile ? 10 : 7;
    const span = Math.max(railSize - inset * 2, 1);
    const minYear = this.years[0];
    const maxYear = this.years[this.years.length - 1];
    const ideal = this.years.map((year) => {
      const progress = (year - minYear) / (maxYear - minYear);
      return inset + progress * span;
    });
    const maxPossibleGap = span / Math.max(this.years.length - 1, 1);
    const minGap = Math.min(isMobile ? 13 : 15, Math.max(8, maxPossibleGap * 0.94));
    const positions = [...ideal];

    for (let index = 1; index < positions.length; index += 1) {
      positions[index] = Math.max(positions[index], positions[index - 1] + minGap);
    }

    const maxPosition = railSize - inset;
    if (positions[positions.length - 1] > maxPosition) {
      positions[positions.length - 1] = maxPosition;
      for (let index = positions.length - 2; index >= 0; index -= 1) {
        positions[index] = Math.min(positions[index], positions[index + 1] - minGap);
      }
    }

    return positions.map((position) => clamp((position / railSize) * 100, 0, 100));
  }

  resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.nodes = this.createNodes();
  }

  createParticles(count) {
    return Array.from({ length: count }, (_, index) => {
      const seed = index + 1;
      return {
        x: this.fract(Math.sin(seed * 83.7) * 51913.8),
        y: this.fract(Math.sin(seed * 21.31) * 82331.1),
        r: 0.45 + this.fract(Math.sin(seed * 17.01) * 991.7) * 1.35,
        a: 0.07 + this.fract(Math.sin(seed * 7.49) * 112.2) * 0.32
      };
    });
  }

  createPulseField(count) {
    return Array.from({ length: count }, (_, index) => {
      const seed = index + 9;
      return {
        x: this.fract(Math.sin(seed * 34.8) * 4719.2),
        y: this.fract(Math.sin(seed * 73.1) * 8712.4),
        delay: this.fract(Math.sin(seed * 11.4) * 891.2),
        scale: 0.55 + this.fract(Math.sin(seed * 4.4) * 91.7) * 1.2
      };
    });
  }

  createNodes() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const minYear = this.years[0];
    const maxYear = this.years[this.years.length - 1];
    const centerX = width / 2;
    const centerY = height / 2;

    return this.events.map((event, index) => {
      const style = CATEGORY_STYLES[event.category] || CATEGORY_STYLES.origin;
      const progress = (event.year - minYear) / (maxYear - minYear);
      const wave = Math.sin(index * 1.19) * 0.22 + Math.cos(index * 0.77) * 0.13;
      return {
        event,
        color: style.color,
        baseX: centerX + (style.lane + wave) * width * 0.38,
        baseY: centerY + (progress - 0.5) * height * 3.05,
        radius: 3.4 + event.importance * 1.15,
        drift: 0.6 + (index % 11) * 0.075
      };
    });
  }

  animate() {
    if (prefersReducedMotion) this.activeIndex = this.targetIndex;
    else this.activeIndex += (this.targetIndex - this.activeIndex) * 0.08;
    this.draw();
    requestAnimationFrame(this.animate);
  }

  draw() {
    const ctx = this.ctx;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const roundedIndex = Math.round(this.activeIndex);
    const activeYear = this.years[roundedIndex] || this.activeYear;
    const activeEvent = this.events.find((event) => event.year === activeYear) || this.primaryEvent;
    const activeNode = this.nodes.find((node) => node.event === activeEvent);
    const focusOffset = activeNode ? height / 2 - activeNode.baseY : 0;
    const time = performance.now() * 0.00034;

    ctx.clearRect(0, 0, width, height);
    this.drawBackgroundField(ctx, width, height, time);

    const visible = [];
    for (const node of this.nodes) {
      const yearDistance = node.event.year - activeYear;
      const depth = clamp(1 - Math.abs(yearDistance) / 15, 0.14, 1);
      const x = node.baseX + Math.sin(time + node.drift) * 9 * depth;
      const y = node.baseY + focusOffset;
      if (y < -140 || y > height + 140) continue;
      visible.push({ ...node, x, y, depth });
    }

    this.drawConnections(ctx, visible, activeYear);
    for (const node of visible) this.drawNode(ctx, node, activeEvent);
  }

  drawBackgroundField(ctx, width, height, time) {
    ctx.save();
    const cx = width / 2;
    const cy = height * 0.38;
    ctx.strokeStyle = "rgba(255, 254, 251, 0.045)";
    ctx.lineWidth = 1;
    for (let ring = 0; ring < 5; ring += 1) {
      const radius = Math.min(width, height) * (0.2 + ring * 0.075);
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * 1.42, radius, time * 0.18 + ring * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const particle of this.particles) {
      const y = (particle.y * height + time * 48 * particle.r) % (height + 24) - 12;
      ctx.globalAlpha = particle.a;
      ctx.fillStyle = "#fffefb";
      ctx.beginPath();
      ctx.arc(particle.x * width, y, particle.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const pulse of this.pulse) {
      const phase = (time * 0.26 + pulse.delay) % 1;
      const radius = (8 + phase * 42) * pulse.scale;
      ctx.globalAlpha = (1 - phase) * 0.12;
      ctx.strokeStyle = "#56d8ff";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pulse.x * width, pulse.y * height, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawConnections(ctx, nodes, activeYear) {
    const sorted = [...nodes].sort((a, b) => a.event.year - b.event.year);
    ctx.save();
    ctx.lineWidth = 1;
    for (let index = 1; index < sorted.length; index += 1) {
      const from = sorted[index - 1];
      const to = sorted[index];
      const distance = Math.abs(to.event.year - activeYear);
      if (distance > 7) continue;
      ctx.strokeStyle = `rgba(255, 254, 251, ${clamp(0.28 - distance / 35, 0.05, 0.28)})`;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.bezierCurveTo(from.x + 70, from.y - 24, to.x - 70, to.y + 24, to.x, to.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawNode(ctx, node, activeEvent) {
    const active = node.event === activeEvent;
    const radius = node.radius * (active ? 1.7 : node.depth);
    ctx.save();
    ctx.globalAlpha = clamp(0.22 + node.depth, 0.22, 1);
    ctx.fillStyle = node.color;
    ctx.shadowBlur = active ? 34 : 12;
    ctx.shadowColor = node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = active ? 0.5 : 0.18;
    ctx.lineWidth = active ? 2 : 1;
    ctx.strokeStyle = node.color;
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius + (active ? 19 : 9), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  fract(number) {
    return number - Math.floor(number);
  }
}

async function loadData() {
  const response = await fetch(CONTENT_PATH);
  if (!response.ok) throw new Error("Content unavailable");
  return response.json();
}

loadData()
  .then((data) => new OnePasswordChronicle(data).init())
  .catch(() => {
    const panel = qs(".event-panel");
    if (panel) {
      panel.innerHTML = "<h1>Timeline unavailable</h1><p>Please refresh the page or try again later.</p>";
    }
  });
