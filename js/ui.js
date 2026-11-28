// Small UI helpers that live outside the main render cycle:
// toast messages, the confirm dialog, and the light/dark theme toggle.

// ---------- Toasts (slide in, then fade out) ----------
function notify(text, isError = false) {
  let box = document.getElementById("toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.setAttribute("aria-live", "polite");
    document.body.append(box);
  }
  const toast = document.createElement("div");
  toast.className = "toast" + (isError ? " err" : "");
  toast.textContent = text;
  box.append(toast);
  setTimeout(() => {
    toast.classList.add("leaving");
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ---------- Confirm dialog: `if (await confirmDialog("Sure?")) { ... }` ----------
function confirmDialog(message, okLabel = "Delete") {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.innerHTML = `
      <div class="dialog" role="dialog" aria-modal="true">
        <p>${esc(message)}</p>
        <div class="actions">
          <button data-answer="no">Cancel</button>
          <button class="primary" data-answer="yes">${okLabel}</button>
        </div>
      </div>`;

    const close = (answer) => {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
      resolve(answer);
    };
    const onKey = (e) => { if (e.key === "Escape") close(false); };

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) close(false);                    // click outside
      else if (e.target.dataset.answer) close(e.target.dataset.answer === "yes");
    });
    document.addEventListener("keydown", onKey);
    document.body.append(overlay);
    overlay.querySelector(".primary").focus();
  });
}

// ---------- Theme (remembers your choice) ----------
const prefersDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
const currentTheme = () => document.documentElement.dataset.theme || (prefersDark() ? "dark" : "light");

function toggleTheme() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch {}
}

try {
  const saved = localStorage.getItem("theme");
  if (saved) document.documentElement.dataset.theme = saved;
} catch {}
