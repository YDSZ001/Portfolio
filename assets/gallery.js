const gallery = document.querySelector("[data-gallery]");
const room = gallery.querySelector(".gallery-room");
const viewport = room.querySelector(".gallery-viewport");
const walls = room.querySelector(".gallery-walls");
const canvas = room.querySelector("canvas");
const context = canvas.getContext("2d");
const tools = gallery.querySelector("[data-gallery-tools]");
const toggle = tools.querySelector(".gallery-toggle");
const playback = tools.querySelector(".gallery-playback");
const help = gallery.querySelector("#gallery-help");
const controls = room.querySelector(".gallery-controls");
const [previous, next] = controls.querySelectorAll("[data-gallery-step]");
const returnButton = controls.querySelector(".gallery-return");
const counter = controls.querySelector(".gallery-count");
const caption = room.querySelector(".gallery-caption");
const readLink = room.querySelector(".gallery-read");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const study = {
  flight: [
    ["任务流程", ["确认拍摄范围", "核对检查项", "开始航拍"]],
    ["中断恢复", ["已完成内容", "剩余拍摄路线", "检查并恢复"]],
  ],
  library: [
    ["座位状态", ["可用", "已选", "不可用"]],
    ["预约确认", ["核对楼层与座位", "确认时间段", "冲突时重新选座"]],
  ],
};

const projects = [...gallery.querySelectorAll(".project-card")].map((card) => ({
  title: card.querySelector("h3").textContent,
  type: card.querySelector(".card-type").textContent,
  href: card.querySelector("a").getAttribute("href"),
  cover: card.querySelector(".cover"),
}));
const exhibits = projects.flatMap((project) => {
  const topic = Object.keys(study).find((key) => project.cover.classList.contains(key));
  const studies = study[topic] || [];
  return [{ project, title: project.title }, ...studies.map(([title, steps]) => ({ project, title, steps }))];
});

const spacing = 242;
const patternLength = spacing * exhibits.length;
const minimumRepeats = Math.ceil(6900 / Math.max(patternLength, spacing));
const repeats = exhibits.length % 2 && minimumRepeats % 2 ? minimumRepeats + 1 : minimumRepeats;
const loopLength = patternLength * repeats;
const radius = loopLength / (2 * Math.PI);
const travelSpeed = 84;
const halfWidth = 242;
const frameHeight = 155;
const framePanelHeight = 215;
const mesh = [];
const near = 42;

function wrap(value, length = loopLength) {
  return ((value % length) + length) % length;
}

function passage(distance, offset = 0, height = 0) {
  const angle = distance / radius;
  return {
    x: radius * (1 - Math.cos(angle)) + offset * Math.cos(angle),
    z: radius * Math.sin(angle) - offset * Math.sin(angle),
    y: height,
  };
}

function band(section, from, to, left, right, lower, upper, color) {
  section.push({
    color,
    points: [
      passage(from, left, lower), passage(to, left, lower),
      passage(to, right, upper), passage(from, right, upper),
    ],
  });
}

function buildRoom() {
  const segmentLength = spacing / 4;
  for (let start = 0; start < loopLength; start += segmentLength) {
    const end = start + segmentLength;
    const planes = [];
    band(planes, start, end, -halfWidth, halfWidth, 0, 0, "#e7d8bd");
    for (const side of [-1, 1]) {
      const wall = side * halfWidth;
      band(planes, start, end, wall, wall, 0, 8, "#d4c2a5");
      band(planes, start, end, wall, wall, 8, 330, side === -1 ? "#fbf5e9" : "#f5ebd8");
      band(planes, start, end, wall, wall, 330, 339, "#e7d9c0");
    }
    mesh.push({ angle: (start + segmentLength / 2) / radius, planes });
  }
}

function makeStudy(exhibit) {
  const surface = document.createElement("div");
  surface.className = "gallery-study";
  surface.classList.toggle("seats", exhibit.project.cover.classList.contains("library"));
  const title = document.createElement("strong");
  title.textContent = exhibit.title;
  const list = document.createElement("ol");
  exhibit.steps.forEach((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    list.append(item);
  });
  const label = document.createElement("p");
  label.className = "study-code";
  label.textContent = exhibit.project.title;
  surface.append(title, list, label);
  return surface;
}

if (context && exhibits.length && typeof ResizeObserver === "function") {
  const frameCount = exhibits.length * repeats;
  const frames = Array.from({ length: frameCount }, (_, index) => {
    const exhibit = exhibits[index % exhibits.length];
    const distance = wrap(330 + index * spacing);
    const side = index % 2 ? 1 : -1;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gallery-frame";
    button.setAttribute("aria-label", exhibit.title);
    button.setAttribute("aria-pressed", "false");
    const art = exhibit.steps ? makeStudy(exhibit) : exhibit.project.cover.cloneNode(true);
    art.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.className = "gallery-label";
    label.setAttribute("aria-hidden", "true");
    label.textContent = exhibit.title;
    button.append(art, label);
    button.addEventListener("dragstart", (event) => event.preventDefault());
    walls.append(button);
    return { ...exhibit, distance, side, button, point: passage(distance, side * (halfWidth - 3), frameHeight) };
  });

  buildRoom();
  let distance = 0;
  let selected = null;
  let roamOrigin = 0;
  let current = -1;
  let camera = roamingCamera(0);
  let animation = 0;
  let lastTime = 0;
  let width = 1;
  let height = 1;
  let focalLength = 300;
  let roomLight;
  let pointer;
  let suppressClick = false;
  let inView = false;
  let mouseInside = false;
  let userPaused = false;

  function canAutoplay() {
    return inView && !document.hidden && !mouseInside && !userPaused && !pointer &&
      selected === null && !reducedMotion.matches && !room.querySelector(":focus-visible");
  }

  function roamingCamera(position) {
    return { ...passage(position, 0, 156), yaw: position / radius + .075 };
  }

  function targetCamera() {
    if (selected === null) return roamingCamera(distance);
    const frame = frames[selected];
    const depth = Math.max(128, Math.min(410, focalLength * framePanelHeight / (height * .68)));
    const offset = frame.side * (halfWidth - 3 - depth);
    const point = passage(frame.distance, offset, frameHeight);
    const yaw = Math.atan2(frame.point.x - point.x, frame.point.z - point.z);
    return { ...point, yaw };
  }

  function cameraPoint(point, sin, cos) {
    const x = point.x - camera.x;
    const z = point.z - camera.z;
    return { x: x * cos - z * sin, z: x * sin + z * cos, y: camera.y - point.y };
  }

  function clipNear(points) {
    const visible = [];
    points.forEach((end, index) => {
      const start = points.at(index - 1);
      if ((start.z >= near) !== (end.z >= near)) {
        const fraction = (near - start.z) / (end.z - start.z);
        visible.push({ x: start.x + fraction * (end.x - start.x), y: start.y + fraction * (end.y - start.y), z: near });
      }
      if (end.z >= near) visible.push(end);
    });
    return visible;
  }

  function paintRoom(sin, cos) {
    context.fillStyle = "#f5eee0";
    context.fillRect(0, 0, width, height);
    const position = Math.atan2(camera.z, radius - camera.x);
    const planes = [];
    for (const segment of mesh) {
      if (Math.cos(segment.angle - position) < -.1) continue;
      for (const plane of segment.planes) {
        const points = clipNear(plane.points.map((point) => cameraPoint(point, sin, cos)));
        if (points.length < 3) continue;
        const depth = points.reduce((sum, point) => sum + point.z, 0) / points.length;
        planes.push({ points, depth, color: plane.color });
      }
    }
    planes.sort((a, b) => b.depth - a.depth);

    planes.forEach(({ points, color }) => {
      context.beginPath();
      points.forEach((point, index) => {
        const x = width * .5 + focalLength * point.x / point.z;
        const y = height * .45 + focalLength * point.y / point.z;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
      context.fillStyle = color;
      context.strokeStyle = color;
      context.lineWidth = 1.15;
      context.fill();
      context.stroke();
    });

    context.fillStyle = roomLight;
    context.fillRect(0, 0, width, height);
  }

  function behindInnerWall(point) {
    const x = camera.x - radius;
    const z = camera.z;
    const dx = point.x - camera.x;
    const dz = point.z - camera.z;
    const along = Math.max(0, Math.min(1, -(x * dx + z * dz) / (dx * dx + dz * dz)));
    return (x + dx * along) ** 2 + (z + dz * along) ** 2 < (radius - halfWidth + 1) ** 2;
  }

  function paintFrames(sin, cos) {
    frames.forEach((frame) => {
      const point = cameraPoint(frame.point, sin, cos);
      const projectedX = point.x * focalLength / point.z;
      const visible = point.z > 75 && Math.abs(projectedX) < width * .5 + 160 && !behindInnerWall(frame.point);
      frame.button.hidden = !visible;
      frame.button.tabIndex = visible && Math.abs(projectedX) < width * .5 ? 0 : -1;
      if (!visible) return;
      const heading = frame.distance / radius - camera.yaw;
      const rotation = Math.PI / 2 - heading + (frame.side === 1 ? Math.PI : 0);
      frame.button.style.transform = `translate3d(${point.x}px, ${point.y}px, ${focalLength - point.z}px) rotateY(${rotation}rad) translate(-50%, -50%)`;
      frame.button.style.zIndex = String(Math.max(1, Math.round(3000 - point.z)));
    });
  }

  function draw(time) {
    animation = 0;
    const target = targetCamera();
    const delta = lastTime ? Math.min(time - lastTime, 50) : 16;
    lastTime = time;
    const eased = reducedMotion.matches ? 1 : 1 - Math.exp(-delta / (selected === null ? 102 : 179));
    let moving = false;
    for (const key of ["x", "y", "z", "yaw"]) {
      let error = target[key] - camera[key];
      if (key === "yaw") error = Math.atan2(Math.sin(error), Math.cos(error));
      const done = Math.abs(error) < (key === "yaw" ? .0006 : .4);
      camera[key] += done ? error : error * eased;
      moving ||= !done;
    }
    const autoplays = canAutoplay();
    const live = autoplays ? "off" : "polite";
    if (caption.getAttribute("aria-live") !== live) caption.setAttribute("aria-live", live);
    if (autoplays && !moving) {
      distance = wrap(distance + travelSpeed * delta / 1000);
      camera = roamingCamera(distance);
      syncCaption();
    }
    const sin = Math.sin(camera.yaw);
    const cos = Math.cos(camera.yaw);
    paintRoom(sin, cos);
    paintFrames(sin, cos);
    if (autoplays || (moving && !reducedMotion.matches)) scheduleDraw();
    else lastTime = 0;
  }

  function scheduleDraw() {
    if (!animation && !room.hidden) animation = requestAnimationFrame(draw);
  }

  function resize() {
    if (room.hidden) return;
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    focalLength = Math.max(170, Math.min(760, width * (width < 600 ? .56 : .65)));
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    walls.style.perspective = `${focalLength}px`;
    roomLight = context.createRadialGradient(width * .50, height * .26, 0, width * .50, height * .26, Math.max(width, height) * .83);
    roomLight.addColorStop(0, "#fff9e940");
    roomLight.addColorStop(.62, "#fff8e612");
    roomLight.addColorStop(1, "#84664027");
    scheduleDraw();
  }

  function slot() {
    return selected ?? Math.round(distance / spacing);
  }

  function syncCaption() {
    const index = wrap(slot(), exhibits.length);
    if (current === index) return;
    current = index;
    caption.querySelector(".gallery-type").textContent = exhibits[index].project.type;
    caption.querySelector(".gallery-title").textContent = exhibits[index].title;
    counter.textContent = `${index + 1} / ${exhibits.length}`;
  }

  function select(index) {
    if (selected !== null) frames[selected].button.setAttribute("aria-pressed", "false");
    selected = index;
    if (selected !== null) {
      frames[selected].button.setAttribute("aria-pressed", "true");
      readLink.href = frames[selected].project.href;
    }
    readLink.hidden = selected === null;
    returnButton.hidden = selected === null;
    help.textContent = selected === null
      ? (reducedMotion.matches
        ? "滚动、滑动或拖动浏览，点击画框聚焦。"
        : "自动循环漫游，悬停即暂停。也可滑动或拖动浏览，点击画框聚焦。")
      : "再次点击画框或选择「查看案例」。按 Esc 回到原来的浏览位置。";
    syncCaption();
    scheduleDraw();
  }

  function move(position) {
    distance = wrap(position);
    if (selected !== null) select(null);
    else {
      syncCaption();
      scheduleDraw();
    }
  }

  function step(change) {
    move((slot() + change) * spacing);
  }

  function returnToRoam() {
    viewport.focus({ preventScroll: true });
    move(roamOrigin);
  }

  function focusExhibit(index) {
    if (selected === index) {
      location.assign(frames[index].project.href);
      return;
    }
    if (selected === null) {
      roamOrigin = wrap(Math.atan2(camera.z, radius - camera.x) * radius);
    }
    distance = index * spacing;
    select(index);
  }

  function setGallery(enabled) {
    gallery.classList.toggle("is-gallery", enabled);
    toggle.textContent = enabled ? "切换网格" : "返回展廊";
    room.hidden = !enabled;
    playback.hidden = !enabled || reducedMotion.matches;
    mouseInside = matchMedia("(any-hover: hover)").matches && room.matches(":hover");
    if (enabled) {
      select(selected);
      resize();
    } else {
      if (selected !== null) {
        move(roamOrigin);
        camera = roamingCamera(distance);
      }
      help.textContent = "选择一件作品阅读案例。";
    }
  }

  frames.forEach((frame, index) => {
    frame.button.addEventListener("click", (event) => {
      if (!suppressClick || event.detail === 0) focusExhibit(index);
    });
  });

  viewport.addEventListener("wheel", (event) => {
    if (!event.cancelable || event.ctrlKey || pointer?.dragging) return;
    const change = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!change) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 280 : 1;
    move(distance + change * unit * .8);
  }, { passive: false });

  viewport.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, distance, dragging: false };
  });

  viewport.addEventListener("pointermove", (event) => {
    if (pointer?.id !== event.pointerId) return;
    const difference = pointer.x - event.clientX;
    if (!pointer.dragging && Math.abs(difference) < Math.max(8, Math.abs(event.clientY - pointer.y))) return;
    if (!pointer.dragging) {
      pointer.dragging = true;
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add("is-dragging");
    }
    move(pointer.distance + difference * (width < 600 ? 1.8 : 1.25));
  });

  function endDrag(event) {
    if (pointer?.id !== event.pointerId) return;
    suppressClick = pointer.dragging;
    pointer = undefined;
    viewport.classList.remove("is-dragging");
    scheduleDraw();
  }

  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  viewport.addEventListener("lostpointercapture", endDrag);
  viewport.addEventListener("pointerleave", (event) => {
    if (pointer && !pointer.dragging) endDrag(event);
  });

  room.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selected !== null) {
      event.preventDefault();
      returnToRoam();
    } else if (viewport.contains(event.target) && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Home") step(-current);
      else if (event.key === "End") step(exhibits.length - 1 - current);
      else step(event.key === "ArrowRight" ? 1 : -1);
    }
  });
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  returnButton.addEventListener("click", returnToRoam);
  room.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") {
      mouseInside = true;
      scheduleDraw();
    }
  });
  room.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") {
      mouseInside = false;
      scheduleDraw();
    }
  });
  room.addEventListener("focusin", scheduleDraw);
  room.addEventListener("focusout", scheduleDraw);
  document.addEventListener("visibilitychange", scheduleDraw);
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(([entry]) => {
      inView = entry.intersectionRatio >= .25;
      scheduleDraw();
    }, { threshold: .25 }).observe(room);
  } else {
    inView = true;
  }
  playback.addEventListener("click", () => {
    userPaused = !userPaused;
    playback.setAttribute("aria-pressed", userPaused);
    scheduleDraw();
  });
  toggle.addEventListener("click", () => setGallery(room.hidden));
  reducedMotion.addEventListener("change", (event) => setGallery(!event.matches));
  new ResizeObserver(resize).observe(viewport);

  tools.hidden = false;
  help.hidden = false;
  setGallery(!reducedMotion.matches);
}
