var APP_VERSION = buildVersionCodeFromDate(new Date(2026, 11, 13, 19, 42, 0));

function setupInstagramHorizontalSwipe() {
  var els = ensureIgPagerStructure();
  if (!els || !els.viewport || els.viewport.dataset.swipeBound === "1") return;
  els.viewport.dataset.swipeBound = "1";

  els.viewport.addEventListener("touchstart", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
    if (!ev.touches || ev.touches.length !== 1) return;
    pagerTouchStartX = ev.touches[0].clientX;
    pagerTouchStartY = ev.touches[0].clientY;
    pagerTouchStartTime = Date.now();
    pagerAxisLock = "";
    isPagerDragging = false;
  }, { passive: true });

  els.viewport.addEventListener("touchmove", function(ev) {
    if (document.body.classList.contains("modal-open")) return;
    if (!ev.touches || ev.touches.length !== 1) return;
    if (activeHoldTimer || activeItemRevertTimer || activeDishCompleteTimer || isPullingRefresh) return;

    var curX = ev.touches[0].clientX;
    var curY = ev.touches[0].clientY;
    var dx = curX - pagerTouchStartX;
    var dy = curY - pagerTouchStartY;

    if (!pagerAxisLock) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        pagerAxisLock = "x";
        isPagerDragging = true;
        cancelCompleteDishHold(false);
        cancelRevertDishHold(false);
        els.activePage.classList.remove("is-inactive-collapsed");
        els.billingPage.classList.remove("is-inactive-collapsed");
        showBottomDockNow();
      } else {
        pagerAxisLock = "y";
        return;
      }
    }

    if (pagerAxisLock !== "x") return;

    var vpWidth = els.viewport.offsetWidth || window.innerWidth || 360;
    // รองรับการลากวนทั้งสองทิศทาง:
    // - อยู่ที่ active แล้วปัดซ้าย (dx < 0) หรืออยู่ที่ billing แล้วปัดขวา (dx > 0) -> วิ่งไปทาง billing (-50%)
    // - อยู่ที่ billing แล้วปัดซ้าย (dx < 0) หรืออยู่ที่ active แล้วปัดขวา (dx > 0) -> วิ่งวนกลับมาทาง active (0%)
    var targetPercent = 0;
    if (currentFilter === "active") {
      targetPercent = dx < 0 ? -50 : 0;
    } else {
      targetPercent = dx > 0 ? -50 : 0;
    }

    var basePercent = currentFilter === "billing" ? -50 : 0;
    var dragRatio = Math.max(-1, Math.min(1, dx / vpWidth));
    var nextPercent = basePercent + (targetPercent - basePercent) * Math.abs(dragRatio);

    setIgPagerTrackPercent(nextPercent, false);
  }, { passive: true });

  function finishPagerSwipe(ev) {
    if (!isPagerDragging) {
      pagerAxisLock = "";
      return;
    }
    isPagerDragging = false;
    pagerAxisLock = "";

    var endX = (ev && ev.changedTouches && ev.changedTouches[0])
      ? ev.changedTouches[0].clientX
      : pagerTouchStartX;
    var dx = endX - pagerTouchStartX;
    var elapsedMs = Math.max(1, Date.now() - pagerTouchStartTime);
    var velocity = Math.abs(dx) / elapsedMs;
    var vpWidth = els.viewport.offsetWidth || window.innerWidth || 360;
    var passedThreshold = Math.abs(dx) > (vpWidth * 0.22) || (velocity > 0.42 && Math.abs(dx) > 28);

    if (passedThreshold) {
      var nextFilter = currentFilter === "active" ? "billing" : "active";
      switchToFilterPage(nextFilter, true);
    } else {
      updatePagerCollapsedState(currentFilter);
      setIgPagerTrackPercent(currentFilter === "billing" ? -50 : 0, true);
    }
  }

  els.viewport.addEventListener("touchend", finishPagerSwipe, { passive: true });
  els.viewport.addEventListener("touchcancel", finishPagerSwipe, { passive: true });
}