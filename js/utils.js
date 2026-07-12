// =========================================================
// MaintainIQ — shared utilities
// =========================================================

function toast(message, type = "info") {
  let stack = document.querySelector(".toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.className = "toast-stack";
    document.body.appendChild(stack);
  }
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function statusBadgeClass(status) {
  return "badge-" + status.toLowerCase().replace(/[^a-z]/g, "");
}

function priorityBadgeClass(priority) {
  return priority === "Critical" ? "badge-critical" : "badge-" + priority.toLowerCase();
}

function fmtDate(d) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtDateTime(d) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function escapeHtml(str = "") {
  return str.replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function initials(name = "?") {
  return name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
}

function timeAgo(date) {
  const s = Math.floor((Date.now() - new Date(date)) / 1000);
  const map = [[31536000,"y"],[2592000,"mo"],[86400,"d"],[3600,"h"],[60,"m"]];
  for (const [secs, label] of map) {
    const v = Math.floor(s / secs);
    if (v >= 1) return `${v}${label} ago`;
  }
  return "just now";
}

// Guard a staff page: redirects to login if not authenticated,
// returns { user, profile }. Optionally restrict to a role.
async function requireAuth(requiredRole = null) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    window.location.href = "index.html";
    return null;
  }
  const { data: profile, error } = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", session.user.id)
    .single();

  if (error || !profile) {
    toast("Could not load your profile.", "error");
    return null;
  }
  if (requiredRole && profile.role !== requiredRole) {
    toast("You don't have access to that section.", "error");
  }
  renderUserChip(profile);
  return { user: session.user, profile };
}

function renderUserChip(profile) {
  const chip = document.getElementById("userChip");
  if (!chip) return;
  chip.innerHTML = `
    <div class="user-avatar" style="background:${profile.avatar_color || '#FF9F1C'}">${initials(profile.full_name)}</div>
    <div>
      <div class="user-name">${escapeHtml(profile.full_name)}</div>
      <div class="user-role">${profile.role}</div>
    </div>`;
}

async function logout() {
  await supabaseClient.auth.signOut();
  window.location.href = "index.html";
}

function setActiveNav(id) {
  document.querySelectorAll(".nav-link").forEach(a => a.classList.remove("active"));
  const el = document.getElementById(id);
  if (el) el.classList.add("active");
}

function debounce(fn, wait = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => toast("Link copied to clipboard", "success"));
}