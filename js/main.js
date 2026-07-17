// Tab navigation.
(function () {
  const buttons = document.querySelectorAll(".tab-btn");
  const panels = document.querySelectorAll(".tab-panel");

  function activateTab(tabId) {
    buttons.forEach((b) => {
      const isMatch = b.dataset.tab === tabId;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-selected", isMatch ? "true" : "false");
    });
    panels.forEach((p) => p.classList.toggle("active", p.id === tabId));
  }

  buttons.forEach((btn) => btn.addEventListener("click", () => activateTab(btn.dataset.tab)));

  // Home-page cards ("Open ->") jump to the corresponding tab the same way the nav does.
  document.querySelectorAll("[data-goto]").forEach((el) => {
    el.addEventListener("click", () => activateTab(el.dataset.goto));
  });
})();
