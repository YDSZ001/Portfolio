const gallery = document.querySelector("[data-gallery]");
const viewport = gallery.querySelector(".gallery-viewport");
const cards = [...gallery.querySelectorAll(".project-card")];
const tools = gallery.querySelector("[data-gallery-tools]");
const controls = gallery.querySelector("[data-gallery-controls]");
const toggle = tools.querySelector("button");
const help = tools.querySelector("p");
const counter = controls.querySelector(".gallery-count");
const [previous, next] = controls.querySelectorAll("button");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

if (cards.length > 1 && CSS.supports("width", "1cqw")) {
  let current = 0;
  let frame = 0;
  let wheelTimer = 0;
  let drag;
  let blockClickUntil = 0;

  function cardCenter(card) {
    return card.offsetLeft + card.offsetWidth / 2;
  }

  function render() {
    frame = 0;
    if (!gallery.classList.contains("is-gallery")) return;

    const viewCenter = viewport.scrollLeft + viewport.clientWidth / 2;
    let closest = Infinity;

    cards.forEach((card, index) => {
      const distance = cardCenter(card) - viewCenter;
      const bend = Math.max(-1, Math.min(1, distance / (viewport.clientWidth * .52)));
      const depth = Math.abs(bend);

      card.style.setProperty("--turn", `${-34 * bend}deg`);
      card.style.setProperty("--lift", `${depth * depth * 25}px`);
      card.style.setProperty("--scale", 1 - depth * .16);
      card.style.setProperty("--depth", Math.round((1 - depth) * 100) + 1);

      if (Math.abs(distance) < closest) {
        current = index;
        closest = Math.abs(distance);
      }
    });

    const position = `${current + 1} / ${cards.length}`;
    if (counter.textContent !== position) counter.textContent = position;
    previous.setAttribute("aria-disabled", current === 0);
    next.setAttribute("aria-disabled", current === cards.length - 1);
  }

  function scheduleRender() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function goTo(index, animate = true) {
    const card = cards[Math.max(0, Math.min(index, cards.length - 1))];
    viewport.scrollTo({
      left: cardCenter(card) - viewport.clientWidth / 2,
      behavior: animate && !reducedMotion.matches ? "smooth" : "instant",
    });
  }

  function finishSlide() {
    clearTimeout(wheelTimer);
    wheelTimer = 0;
    render();
    viewport.classList.remove("is-sliding");
    goTo(current);
  }

  function showGallery(enabled) {
    clearTimeout(wheelTimer);
    wheelTimer = 0;
    gallery.classList.toggle("is-gallery", enabled);
    toggle.setAttribute("aria-pressed", enabled);
    controls.hidden = !enabled;
    viewport.tabIndex = enabled ? 0 : -1;
    help.textContent = enabled
      ? "滚动、滑动或左右拖动浏览，点击作品查看案例。"
      : "选择一件作品阅读案例。";

    if (enabled) {
      goTo(current, false);
      render();
    }
  }

  tools.hidden = false;
  showGallery(!reducedMotion.matches);

  toggle.addEventListener("click", () => showGallery(controls.hidden));
  reducedMotion.addEventListener("change", (event) => showGallery(!event.matches));
  viewport.addEventListener("scroll", scheduleRender, { passive: true });
  new ResizeObserver(scheduleRender).observe(viewport);

  controls.addEventListener("click", (event) => {
    const button = event.target.closest("[data-gallery-step]");
    if (button && button.getAttribute("aria-disabled") !== "true") {
      goTo(current + Number(button.dataset.galleryStep));
    }
  });

  viewport.addEventListener("keydown", (event) => {
    if (controls.hidden || event.altKey || event.ctrlKey || event.metaKey) return;
    const steps = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: cards.length - 1 };
    if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      if (event.target !== viewport) viewport.focus({ preventScroll: true });
      goTo(steps[event.key]);
    }
  });

  viewport.addEventListener("wheel", (event) => {
    if (controls.hidden || drag || !event.cancelable || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

    const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientWidth : 1;
    const change = event.deltaY * multiplier;
    const max = viewport.scrollWidth - viewport.clientWidth;
    if ((change < 0 && viewport.scrollLeft <= 1) || (change > 0 && viewport.scrollLeft >= max - 1)) return;

    event.preventDefault();
    viewport.classList.add("is-sliding");
    viewport.scrollLeft += change;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(finishSlide, 140);
  }, { passive: false });

  viewport.addEventListener("pointerdown", (event) => {
    if (controls.hidden || event.pointerType !== "mouse" || event.button !== 0) return;
    blockClickUntil = 0;
    drag = { id: event.pointerId, x: event.clientX, left: viewport.scrollLeft, active: false };
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const change = event.clientX - drag.x;
    if (!drag.active && Math.abs(change) < 7) return;

    if (!drag.active) {
      drag.active = true;
      clearTimeout(wheelTimer);
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add("is-sliding", "is-dragging");
    }
    viewport.scrollLeft = drag.left - change;
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const wasDragging = drag.active;
    drag = undefined;
    if (wasDragging) {
      blockClickUntil = performance.now() + 300;
      viewport.classList.remove("is-dragging");
      finishSlide();
    }
  }

  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  viewport.addEventListener("lostpointercapture", endDrag);
  viewport.addEventListener("pointerleave", (event) => {
    if (drag && !drag.active) endDrag(event);
  });
  viewport.addEventListener("dragstart", (event) => {
    if (!controls.hidden) event.preventDefault();
  });
  viewport.addEventListener("click", (event) => {
    if (event.detail && performance.now() < blockClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, { capture: true });
}
