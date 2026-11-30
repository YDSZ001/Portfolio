const gallery = document.querySelector("[data-gallery]");
const room = gallery.querySelector(".gallery-room");
const viewport = room.querySelector(".gallery-viewport");
const walls = room.querySelector(".gallery-walls");
const canvas = room.querySelector("canvas");
const context = canvas.getContext("2d");
const tools = gallery.querySelector("[data-gallery-tools]");
const toggle = tools.querySelector("button");
const help = tools.querySelector("p");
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

const radius = 1380;
const halfWidth = 242;
const frameHeight = 155;
const mesh = [];
const near = 42;

function passage(distance, offset = 0, height = 0) {
  const angle = distance / radius;
  return {
    x: radius * (1 - Math.cos(angle)) + offset * Math.cos(angle),
    z: radius * Math.sin(angle) - offset * Math.sin(angle),
    y: height,
  };
}

function band(from, to, left, right, lower, upper, color) {
  mesh.push({
    color,
    points: [
      passage(from, left, lower), passage(to, left, lower),
      passage(to, right, upper), passage(from, right, upper),
    ],
  });
}

function buildRoom(length) {
  for (let start = -490; start < length + 1500; start += 70) {
    const end = start + 70;
    band(start, end, -halfWidth, halfWidth, 0, 0, "#e8d6ba");
    for (const side of [-1, 1]) {
      const wall = side * halfWidth;
      band(start, end, wall, wall, 0, 10, "#d5c0a2");
      band(start, end, wall, wall, 10, 330, side === -1 ? "#faf2e3" : "#f2e6d0");
      band(start, end, wall, wall, 330, 344, "#e8d7bb");
    }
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
  const frames = exhibits.map((exhibit, index) => {
    const distance = 330 + index * 242;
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

  const maxDistance = frames.at(-1).distance - 300;
  buildRoom(maxDistance);
  let distance = 0;
  let selected = null;
  let current = -1;
  let camera = roamingCamera(0);
  let animation = 0;
  let lastTime = 0;
  let width = 1;
  let height = 1;
  let focalLength = 300;
  let pointer;
  let suppressClick = false;

  function roamingCamera(position) {
    return { ...passage(position, 0, 156), yaw: position / radius + .075 };
  }

  function targetCamera() {
    if (selected === null) return roamingCamera(distance);
    const frame = frames[selected];
    const offset = width < 600 ? 57 : -28;
    const point = passage(frame.distance - 29, frame.side * offset, 158);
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
    context.fillStyle = "#f6edda";
    context.fillRect(0, 0, width, height);
    const planes = mesh.map((plane) => {
      const points = clipNear(plane.points.map((point) => cameraPoint(point, sin, cos)));
      const depth = points.reduce((sum, point) => sum + point.z, 0) / points.length;
      return { points, depth, color: plane.color };
    }).filter((plane) => plane.points.length >= 3).sort((a, b) => b.depth - a.depth);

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

    const light = context.createRadialGradient(width * .52, height * .34, 0, width * .52, height * .34, Math.max(width, height) * .81);
    light.addColorStop(0, "#fff9eb2b");
    light.addColorStop(1, "#8c694224");
    context.fillStyle = light;
    context.fillRect(0, 0, width, height);
  }

  function paintFrames(sin, cos) {
    frames.forEach((frame) => {
      const point = cameraPoint(frame.point, sin, cos);
      const projectedX = point.x * focalLength / point.z;
      const visible = point.z > 75 && Math.abs(projectedX) < width * .5 + 160;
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
    const sin = Math.sin(camera.yaw);
    const cos = Math.cos(camera.yaw);
    paintRoom(sin, cos);
    paintFrames(sin, cos);
    if (moving && !reducedMotion.matches) scheduleDraw();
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
    scheduleDraw();
  }

  function syncInterface() {
    const index = selected ?? Math.max(0, Math.min(frames.length - 1, Math.round(distance / 242)));
    if (current !== index) {
      current = index;
      caption.querySelector(".gallery-type").textContent = frames[index].project.type;
      caption.querySelector(".gallery-title").textContent = frames[index].title;
      counter.textContent = `${index + 1} / ${frames.length}`;
      previous.setAttribute("aria-disabled", index === 0);
      next.setAttribute("aria-disabled", index === frames.length - 1);
    }
    readLink.hidden = selected === null;
    returnButton.hidden = selected === null;
    if (selected !== null) readLink.href = frames[index].project.href;
    frames.forEach((frame, frameIndex) => frame.button.setAttribute("aria-pressed", selected === frameIndex));
    help.textContent = selected === null
      ? "滚动、滑动或拖动前进，点击画框聚焦。"
      : "再次点击画框进入案例，按 Esc 返回漫游。";
  }

  function move(position) {
    selected = null;
    distance = Math.min(maxDistance, Math.max(0, position));
    syncInterface();
    scheduleDraw();
  }

  function step(change) {
    const index = Math.min(frames.length - 1, Math.max(0, current + change));
    if (index !== current) move(index * 242);
  }

  function focusExhibit(index) {
    if (selected === index) {
      location.assign(frames[index].project.href);
      return;
    }
    selected = index;
    distance = Math.min(maxDistance, index * 242);
    syncInterface();
    scheduleDraw();
  }

  function setGallery(enabled) {
    gallery.classList.toggle("is-gallery", enabled);
    toggle.setAttribute("aria-pressed", enabled);
    room.hidden = !enabled;
    if (enabled) {
      syncInterface();
      resize();
    } else {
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
    if (!change || (selected === null && ((change < 0 && distance === 0) || (change > 0 && distance === maxDistance)))) return;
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
  }

  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  viewport.addEventListener("lostpointercapture", endDrag);
  viewport.addEventListener("pointerleave", (event) => {
    if (pointer && !pointer.dragging) endDrag(event);
  });

  room.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selected !== null) {
      viewport.focus({ preventScroll: true });
      move(distance);
    } else if (viewport.contains(event.target) && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Home" || event.key === "End") move(event.key === "Home" ? 0 : maxDistance);
      else step(event.key === "ArrowRight" ? 1 : -1);
    }
  });
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  returnButton.addEventListener("click", () => {
    viewport.focus({ preventScroll: true });
    move(distance);
  });
  toggle.addEventListener("click", () => setGallery(room.hidden));
  reducedMotion.addEventListener("change", (event) => setGallery(!event.matches));
  new ResizeObserver(resize).observe(viewport);

  tools.hidden = false;
  setGallery(!reducedMotion.matches);
}
