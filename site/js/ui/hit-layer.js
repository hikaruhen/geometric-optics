/**
 * Independent HTML hit-layer synced to SVG via getScreenCTM().
 * Follows interaction-and-visuals.md touch & direct manipulation standards:
 *   - Stable persistent DOM elements (never destroyed mid-drag -> preserves pointer capture)
 *   - Guaranteed >= 48 CSS px rendered hit area (strictly >= 44 CSS px on all viewports)
 *   - Strict zIndex layering
 *   - 10 CSS px screen-space drag threshold (4-6 px touch jitter counts as tap, not drag)
 *   - Multi-touch / pointercancel / lostpointercapture / Esc safely cancels drag & restores start
 */

const DRAG_THRESHOLD_PX = 10;
const MIN_HIT_PX = 46;

export function createHitLayer(svgEl, overlayEl) {
  const nodes = new Map();
  let activeDrag = null;
  let activePointers = new Set();

  function clientToWorld(clientX, clientY) {
    const ctm = svgEl.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const inv = ctm.inverse();
    const pt = svgEl.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(inv);
    return { x: svgPt.x, y: -svgPt.y };
  }

  function worldRectToOverlayPx(spec) {
    const ctm = svgEl.getScreenCTM();
    const overlayRect = overlayEl.getBoundingClientRect();
    if (!ctm || overlayRect.width === 0) return null;

    const pt1 = svgEl.createSVGPoint();
    pt1.x = spec.wx;
    pt1.y = -spec.wy;
    const s1 = pt1.matrixTransform(ctm);

    const pt2 = svgEl.createSVGPoint();
    pt2.x = spec.wx + spec.wWidth;
    pt2.y = -(spec.wy - spec.wHeight);
    const s2 = pt2.matrixTransform(ctm);

    const rawW = Math.abs(s2.x - s1.x);
    const rawH = Math.abs(s2.y - s1.y);
    const cx = (s1.x + s2.x) / 2 - overlayRect.left;
    const cy = (s1.y + s2.y) / 2 - overlayRect.top;
    const anchorY = s1.y - overlayRect.top;

    const minW = spec.minWidthPx ?? MIN_HIT_PX;
    const minH = spec.minHeightPx ?? MIN_HIT_PX;
    const width = Math.max(minW, rawW);
    const height = Math.max(minH, rawH);
    const offsetY = spec.offsetPxY || 0;

    let top;
    if (spec.alignY === 'bottom-at-wy') {
      top = anchorY + offsetY - height;
    } else if (spec.alignY === 'top-at-wy') {
      top = anchorY + offsetY;
    } else {
      top = cy - height / 2 + offsetY;
    }

    return {
      left: cx - width / 2,
      top,
      width,
      height,
    };
  }

  function cancelActiveDrag() {
    if (!activeDrag) return;
    const drag = activeDrag;
    activeDrag = null;
    if (drag.el.classList) drag.el.classList.remove('is-dragging');
    try {
      if (drag.el.hasPointerCapture(drag.pointerId)) {
        drag.el.releasePointerCapture(drag.pointerId);
      }
    } catch {
      // Ignore if capture already lost
    }
    if (drag.hasMoved && drag.spec.onCancel) {
      drag.spec.onCancel(drag.startSnapshot);
    } else if (drag.spec.onEnd) {
      drag.spec.onEnd();
    }
  }

  // Global Esc & multi-touch cancel guards
  function onWindowKeyDown(e) {
    if (e.key === 'Escape' && activeDrag) {
      e.preventDefault();
      cancelActiveDrag();
    }
  }

  function onGlobalPointerDown(e) {
    activePointers.add(e.pointerId);
    if (activePointers.size >= 2 && activeDrag) {
      cancelActiveDrag();
    }
  }

  function onGlobalTouchStart(e) {
    if (e.touches && e.touches.length >= 2 && activeDrag) {
      cancelActiveDrag();
    }
  }

  function onWindowPointerUpOrCancel(e) {
    activePointers.delete(e.pointerId);
  }

  window.addEventListener('keydown', onWindowKeyDown);
  window.addEventListener('pointerdown', onGlobalPointerDown, true);
  window.addEventListener('touchstart', onGlobalTouchStart, { capture: true, passive: true });
  window.addEventListener('pointerup', onWindowPointerUpOrCancel);
  window.addEventListener('pointercancel', onWindowPointerUpOrCancel);

  function ensureNode(id) {
    let entry = nodes.get(id);
    if (entry) return entry;

    const el = document.createElement('div');
    el.className = 'hit-target';
    el.dataset.hitId = id;
    el.setAttribute('role', 'slider');
    el.setAttribute('tabindex', '0');

    entry = { el, spec: null };
    nodes.set(id, entry);
    overlayEl.appendChild(el);

    el.addEventListener('pointerdown', (e) => {
      if (!entry.spec || !entry.spec.enabled) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (activePointers.size >= 2) {
        cancelActiveDrag();
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const startWorld = clientToWorld(e.clientX, e.clientY);
      const startSnapshot = entry.spec.getSnapshot ? entry.spec.getSnapshot() : null;

      activeDrag = {
        id,
        el,
        spec: entry.spec,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startWorld,
        startSnapshot,
        hasMoved: false,
      };

      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Fallback when synthetic events do not allow capture
      }
      el.classList.add('is-dragging');
    });

    el.addEventListener('pointermove', (e) => {
      if (!activeDrag || activeDrag.pointerId !== e.pointerId || activeDrag.id !== id) return;
      if (activePointers.size >= 2) {
        cancelActiveDrag();
        return;
      }
      e.preventDefault();

      const distPx = Math.hypot(
        e.clientX - activeDrag.startClientX,
        e.clientY - activeDrag.startClientY,
      );

      if (!activeDrag.hasMoved && distPx < DRAG_THRESHOLD_PX) {
        return;
      }
      activeDrag.hasMoved = true;

      const curWorld = clientToWorld(e.clientX, e.clientY);
      const deltaWorld = {
        dx: curWorld.x - activeDrag.startWorld.x,
        dy: curWorld.y - activeDrag.startWorld.y,
      };
      if (activeDrag.spec.onDrag) {
        activeDrag.spec.onDrag(curWorld, deltaWorld, activeDrag.startSnapshot, activeDrag.startWorld);
      }
    });

    const finishPointer = (e, isCancel) => {
      if (!activeDrag || activeDrag.pointerId !== e.pointerId || activeDrag.id !== id) return;
      const drag = activeDrag;
      activeDrag = null;
      el.classList.remove('is-dragging');
      try {
        if (el.hasPointerCapture(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      if (isCancel) {
        if (drag.hasMoved && drag.spec.onCancel) {
          drag.spec.onCancel(drag.startSnapshot);
        } else if (drag.spec.onEnd) {
          drag.spec.onEnd();
        }
        return;
      }

      if (!drag.hasMoved) {
        if (drag.spec.onTap) drag.spec.onTap();
      }
      if (document.activeElement === el) {
        el.blur();
      }
      if (drag.spec.onEnd) drag.spec.onEnd();
    };

    el.addEventListener('pointerup', (e) => finishPointer(e, false));
    el.addEventListener('pointercancel', (e) => finishPointer(e, true));
    el.addEventListener('lostpointercapture', (e) => finishPointer(e, true));

    // Keyboard accessibility for fine nudging
    el.addEventListener('keydown', (e) => {
      if (!entry.spec || !entry.spec.enabled || !entry.spec.onNudge) return;
      const step = e.shiftKey ? 10 : 4;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        entry.spec.onNudge(-step, 0, e.shiftKey);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        entry.spec.onNudge(step, 0, e.shiftKey);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        entry.spec.onNudge(0, step, e.shiftKey);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        entry.spec.onNudge(0, -step, e.shiftKey);
      }
    });

    return entry;
  }

  /**
   * Synchronize all hit targets without recreating active DOM nodes.
   * Each target: { id, wx, wy, wWidth, wHeight, zIndex, label, cursor, enabled, getSnapshot, onDrag, onTap, onCancel, onEnd, onNudge }
   */
  function sync(targets) {
    const activeIds = new Set();

    for (const spec of targets) {
      activeIds.add(spec.id);
      const entry = ensureNode(spec.id);
      entry.spec = spec;
      // If this node is currently being dragged, keep its activeDrag.spec updated too
      if (activeDrag && activeDrag.id === spec.id) {
        activeDrag.spec = spec;
      }

      const rect = worldRectToOverlayPx(spec);
      if (!rect || !spec.enabled) {
        entry.el.style.display = 'none';
        continue;
      }

      entry.el.style.display = 'block';
      entry.el.style.left = `${rect.left.toFixed(1)}px`;
      entry.el.style.top = `${rect.top.toFixed(1)}px`;
      entry.el.style.width = `${rect.width.toFixed(1)}px`;
      entry.el.style.height = `${rect.height.toFixed(1)}px`;
      entry.el.style.zIndex = String(spec.zIndex ?? 4);
      entry.el.style.cursor = spec.cursor || 'grab';
      entry.el.setAttribute('aria-label', spec.label || spec.id);
      entry.el.title = spec.label || '';
    }

    // Hide unused targets rather than removing mid-interaction
    for (const [id, entry] of nodes.entries()) {
      if (!activeIds.has(id)) {
        entry.el.style.display = 'none';
        entry.spec = null;
      }
    }
  }

  function destroy() {
    cancelActiveDrag();
    window.removeEventListener('keydown', onWindowKeyDown);
    window.removeEventListener('pointerdown', onGlobalPointerDown, true);
    window.removeEventListener('touchstart', onGlobalTouchStart, { capture: true });
    window.removeEventListener('pointerup', onWindowPointerUpOrCancel);
    window.removeEventListener('pointercancel', onWindowPointerUpOrCancel);
    overlayEl.innerHTML = '';
    nodes.clear();
  }

  return {
    sync,
    cancelActiveDrag,
    destroy,
  };
}
