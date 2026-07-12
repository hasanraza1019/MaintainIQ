// =========================================================
// MaintainIQ — Dashboard logic
// =========================================================

let ME = null;          // { user, profile }
let ASSETS = [];
let ISSUES = [];
let TECHNICIANS = [];

// Note: the "Reported" -> "Assigned" and "Reopened" -> "Assigned" transitions
// happen via the Assignment dropdown (assignTechnician), not as a manual
// button here, since assignment must always name a technician.
const STATUS_FLOW = {
  "Reported": [],
  "Assigned": ["Inspection Started"],
  "Inspection Started": ["Maintenance In Progress"],
  "Maintenance In Progress": ["Waiting for Parts", "__RESOLVE__"],
  "Waiting for Parts": ["Maintenance In Progress"],
  "Resolved": ["Closed", "Reopened"],
  "Closed": ["Reopened"],
  "Reopened": [],
};

async function init() {
  ME = await requireAuth();
  if (!ME) return;

  document.getElementById("greeting").textContent = `Welcome back, ${ME.profile.full_name.split(" ")[0]}`;
  if (ME.profile.role !== "admin") {
    document.getElementById("issuesSub").textContent = "Issues assigned to you and open across the floor.";
  }

  await Promise.all([loadTechnicians(), loadAssets(), loadIssues()]);
  renderStats();
  renderCriticalList();
  renderRecentActivity();
  renderAssets();
  renderIssues();
}

async function loadTechnicians() {
  const { data } = await supabaseClient.from("profiles").select("*").order("full_name");
  TECHNICIANS = data || [];
}

async function loadAssets() {
  const { data, error } = await supabaseClient.from("assets").select("*").order("created_at", { ascending: false });
  if (error) { toast("Failed to load assets: " + error.message, "error"); return; }
  ASSETS = data || [];
  const cats = [...new Set(ASSETS.map(a => a.category))];
  const sel = document.getElementById("assetCategoryFilter");
  sel.innerHTML = `<option value="">All categories</option>` + cats.map(c => `<option>${escapeHtml(c)}</option>`).join("");
}

async function loadIssues() {
  const { data, error } = await supabaseClient.from("issues").select("*").order("created_at", { ascending: false });
  if (error) { toast("Failed to load issues: " + error.message, "error"); return; }
  ISSUES = data || [];
}

// ---------------- Tabs ----------------
function showTab(tab) {
  ["overview", "assets", "issues"].forEach(t => {
    document.getElementById("tab-" + t).style.display = t === tab ? "block" : "none";
  });
  setActiveNav("nav" + tab[0].toUpperCase() + tab.slice(1));
}

// ---------------- Overview ----------------
function renderStats() {
  const total = ASSETS.length;
  const operational = ASSETS.filter(a => a.status === "Operational").length;
  const openIssues = ISSUES.filter(i => !["Resolved", "Closed"].includes(i.status)).length;
  const critical = ISSUES.filter(i => i.priority === "Critical" && !["Resolved", "Closed"].includes(i.status)).length;

  const cards = [
    { label: "Total Assets", value: total, accent: "var(--teal)" },
    { label: "Operational", value: operational, accent: "var(--teal)" },
    { label: "Open Issues", value: openIssues, accent: "var(--amber)" },
    { label: "Critical Issues", value: critical, accent: "var(--red)" },
  ];
  document.getElementById("statGrid").innerHTML = cards.map(c => `
    <div class="stat-card" style="--accent:${c.accent}">
      <div class="stat-label">${c.label}</div>
      <div class="stat-value">${c.value}</div>
    </div>`).join("");
}

function renderCriticalList() {
  const items = ISSUES
    .filter(i => ["High", "Critical"].includes(i.priority) && !["Resolved", "Closed"].includes(i.status))
    .slice(0, 6);

  const el = document.getElementById("criticalList");
  if (!items.length) { el.innerHTML = `<p class="muted" style="font-size:13px;">Nothing urgent right now. 🎉</p>`; return; }

  el.innerHTML = items.map(i => {
    const asset = ASSETS.find(a => a.id === i.asset_id);
    return `
    <div class="flex between" style="padding:10px 0;border-bottom:1px solid var(--border);cursor:pointer;" onclick="openIssueModal('${i.id}')">
      <div>
        <div style="font-size:13.5px;font-weight:600;">${escapeHtml(i.title)}</div>
        <div class="faint mono" style="font-size:11.5px;margin-top:2px;">${i.issue_number} · ${asset ? escapeHtml(asset.name) : "—"}</div>
      </div>
      <span class="badge ${priorityBadgeClass(i.priority)}">${i.priority}</span>
    </div>`;
  }).join("");
}

function renderRecentActivity() {
  supabaseClient.from("asset_history").select("*").order("created_at", { ascending: false }).limit(8)
    .then(({ data }) => {
      const el = document.getElementById("recentActivity");
      if (!data || !data.length) { el.innerHTML = `<p class="muted" style="font-size:13px;">No activity yet.</p>`; return; }
      el.innerHTML = data.map(h => `
        <div class="tl-item">
          <div class="tl-action">${escapeHtml(h.action)}</div>
          <div class="tl-meta">${h.actor} · ${timeAgo(h.created_at)}</div>
          ${h.details ? `<div class="tl-details">${escapeHtml(h.details)}</div>` : ""}
        </div>`).join("");
    });
}

// ---------------- Assets tab ----------------
const debouncedAssetFilter = debounce(renderAssets, 200);

function renderAssets() {
  const q = (document.getElementById("assetSearch")?.value || "").toLowerCase();
  const status = document.getElementById("assetStatusFilter")?.value;
  const category = document.getElementById("assetCategoryFilter")?.value;

  let list = ASSETS.filter(a =>
    (!q || a.name.toLowerCase().includes(q) || a.asset_code.toLowerCase().includes(q) || a.location.toLowerCase().includes(q)) &&
    (!status || a.status === status) &&
    (!category || a.category === category)
  );

  const body = document.getElementById("assetsTableBody");
  if (!list.length) { body.innerHTML = `<tr><td colspan="6"><div class="empty-state"><h3>No assets found</h3><p>Try adjusting your search or filters.</p></div></td></tr>`; return; }

  body.innerHTML = list.map(a => `
    <tr onclick="openAssetDetail('${a.id}')">
      <td><strong>${escapeHtml(a.name)}</strong></td>
      <td class="code">${escapeHtml(a.asset_code)}</td>
      <td>${escapeHtml(a.category)}</td>
      <td>${escapeHtml(a.location)}</td>
      <td><span class="badge ${statusBadgeClass(a.status)}"><span class="badge-dot"></span>${a.status}</span></td>
      <td class="muted">${fmtDate(a.next_service_date)}</td>
    </tr>`).join("");
}

// -- Asset modal (create / edit) --
function openAssetModal(id = null) {
  const form = document.getElementById("assetForm");
  form.reset();
  document.getElementById("assetId").value = "";
  document.getElementById("assetModalTitle").textContent = "Register Asset";

  if (id) {
    const a = ASSETS.find(x => x.id === id);
    document.getElementById("assetModalTitle").textContent = "Edit Asset";
    document.getElementById("assetId").value = a.id;
    document.getElementById("assetName").value = a.name;
    document.getElementById("assetCode").value = a.asset_code;
    document.getElementById("assetCategory").value = a.category;
    document.getElementById("assetLocation").value = a.location;
    document.getElementById("assetCondition").value = a.condition;
    document.getElementById("assetLastService").value = a.last_service_date || "";
    document.getElementById("assetNextService").value = a.next_service_date || "";
    document.getElementById("assetNotes").value = a.notes || "";
  }
  document.getElementById("assetModal").style.display = "flex";
}
function closeAssetModal() { document.getElementById("assetModal").style.display = "none"; }

document.getElementById("assetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("assetSubmitBtn");
  btn.disabled = true; btn.textContent = "Saving...";

  const id = document.getElementById("assetId").value;
  const payload = {
    name: document.getElementById("assetName").value.trim(),
    asset_code: document.getElementById("assetCode").value.trim().toUpperCase(),
    category: document.getElementById("assetCategory").value.trim(),
    location: document.getElementById("assetLocation").value.trim(),
    condition: document.getElementById("assetCondition").value,
    last_service_date: document.getElementById("assetLastService").value || null,
    next_service_date: document.getElementById("assetNextService").value || null,
    notes: document.getElementById("assetNotes").value.trim() || null,
  };

  let error;
  if (id) {
    ({ error } = await supabaseClient.from("assets").update(payload).eq("id", id));
  } else {
    payload.created_by = ME.user.id;
    ({ error } = await supabaseClient.from("assets").insert(payload));
  }

  btn.disabled = false; btn.textContent = "Save Asset";

  if (error) {
    toast(error.code === "23505" ? "Asset code already exists." : error.message, "error");
    return;
  }
  toast(id ? "Asset updated." : "Asset registered.", "success");
  closeAssetModal();
  await loadAssets();
  renderAssets();
  renderStats();
});

// -- Asset detail (QR + nameplate + history) --
async function openAssetDetail(id) {
  const modal = document.getElementById("assetDetailModal");
  const body = document.getElementById("assetDetailBody");
  modal.style.display = "flex";
  body.innerHTML = `<p class="muted">Loading...</p>`;

  const a = ASSETS.find(x => x.id === id);
  const { data: history } = await supabaseClient.from("asset_history").select("*").eq("asset_id", id).order("created_at", { ascending: false });
  const url = publicAssetUrl(a.asset_code);

  body.innerHTML = `
    <div class="nameplate mb-24">
      <div class="flex between wrap gap-16">
        <div>
          <div class="faint" style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;">${escapeHtml(a.category)}</div>
          <h2 style="font-size:20px;margin-top:4px;">${escapeHtml(a.name)}</h2>
          <div class="mono muted mt-8" style="font-size:12.5px;">${escapeHtml(a.asset_code)} · ${escapeHtml(a.location)}</div>
          <div class="mt-16"><span class="badge ${statusBadgeClass(a.status)}"><span class="badge-dot"></span>${a.status}</span></div>
          <div class="flex gap-8 mt-16">
            <button class="btn btn-sm" onclick="closeAssetDetail();openAssetModal('${a.id}')">Edit</button>
            <button class="btn btn-sm" onclick="copyToClipboard('${url}')">Copy Public Link</button>
            <a class="btn btn-sm" href="${url}" target="_blank">Open Public Page ↗</a>
          </div>
        </div>
        <div id="qrHolder" class="qr-box"></div>
      </div>
    </div>
    <div class="grid-2">
      <div>
        <div class="section-title">Details</div>
        <div class="card card-tight" style="font-size:13.5px;">
          <div class="flex between mb-8"><span class="muted">Condition</span><span>${a.condition}</span></div>
          <div class="flex between mb-8"><span class="muted">Last service</span><span>${fmtDate(a.last_service_date)}</span></div>
          <div class="flex between mb-8"><span class="muted">Next service</span><span>${fmtDate(a.next_service_date)}</span></div>
          <div class="flex between"><span class="muted">Registered</span><span>${fmtDate(a.created_at)}</span></div>
          ${a.notes ? `<div class="mt-16 muted" style="font-size:12.5px;">${escapeHtml(a.notes)}</div>` : ""}
        </div>
        <button class="btn btn-sm mt-16" onclick="downloadQrPng(document.getElementById('qrHolder'), '${a.asset_code}-qr.png')">⬇ Download QR</button>
      </div>
      <div>
        <div class="section-title">Asset History</div>
        <div class="timeline" style="max-height:320px;overflow-y:auto;">
          ${(history || []).map(h => `
            <div class="tl-item">
              <div class="tl-action">${escapeHtml(h.action)}</div>
              <div class="tl-meta">${h.actor} · ${fmtDateTime(h.created_at)}</div>
              ${h.details ? `<div class="tl-details">${escapeHtml(h.details)}</div>` : ""}
            </div>`).join("") || `<p class="muted" style="font-size:13px;">No history yet.</p>`}
        </div>
      </div>
    </div>`;

  renderQrInto(document.getElementById("qrHolder"), url, 140);
}
function closeAssetDetail() { document.getElementById("assetDetailModal").style.display = "none"; }

// ---------------- Issues tab ----------------
const debouncedIssueFilter = debounce(renderIssues, 200);

function renderIssues() {
  const q = (document.getElementById("issueSearch")?.value || "").toLowerCase();
  const status = document.getElementById("issueStatusFilter")?.value;
  const priority = document.getElementById("issuePriorityFilter")?.value;
  const mine = document.getElementById("myIssuesOnly")?.checked;

  let list = ISSUES.filter(i =>
    (!q || i.title.toLowerCase().includes(q) || i.issue_number.toLowerCase().includes(q)) &&
    (!status || i.status === status) &&
    (!priority || i.priority === priority) &&
    (!mine || i.assigned_to === ME.user.id)
  );

  const body = document.getElementById("issuesTableBody");
  if (!list.length) { body.innerHTML = `<tr><td colspan="7"><div class="empty-state"><h3>No issues found</h3><p>Try adjusting your search or filters.</p></div></td></tr>`; return; }

  body.innerHTML = list.map(i => {
    const asset = ASSETS.find(a => a.id === i.asset_id);
    const tech = TECHNICIANS.find(t => t.id === i.assigned_to);
    return `
    <tr onclick="openIssueModal('${i.id}')">
      <td class="code">${i.issue_number}</td>
      <td><strong>${escapeHtml(i.title)}</strong>${i.ai_suggested ? ` <span class="pill">AI</span>` : ""}</td>
      <td>${asset ? escapeHtml(asset.name) : "—"}</td>
      <td><span class="badge ${priorityBadgeClass(i.priority)}">${i.priority}</span></td>
      <td><span class="badge ${statusBadgeClass(i.status)}"><span class="badge-dot"></span>${i.status}</span></td>
      <td class="muted">${tech ? escapeHtml(tech.full_name) : "Unassigned"}</td>
      <td class="muted">${timeAgo(i.created_at)}</td>
    </tr>`;
  }).join("");
}

// -- Issue detail / workflow modal --
async function openIssueModal(id) {
  const modal = document.getElementById("issueModal");
  const body = document.getElementById("issueModalBody");
  modal.style.display = "flex";
  body.innerHTML = `<p class="muted">Loading...</p>`;

  const i = ISSUES.find(x => x.id === id);
  const asset = ASSETS.find(a => a.id === i.asset_id);
  const { data: records } = await supabaseClient.from("maintenance_records").select("*").eq("issue_id", id).order("performed_at", { ascending: false });

  const isAdmin = ME.profile.role === "admin";
  const isMine = i.assigned_to === ME.user.id;
  const canAct = isAdmin || isMine;
  const nextOptions = STATUS_FLOW[i.status] || [];

  body.innerHTML = `
    <div class="flex between wrap gap-8 mb-16">
      <div>
        <div class="mono faint" style="font-size:12px;">${i.issue_number}</div>
        <h3 style="font-size:18px;margin-top:2px;">${escapeHtml(i.title)}</h3>
      </div>
      <div class="flex gap-8">
        <span class="badge ${priorityBadgeClass(i.priority)}">${i.priority}</span>
        <span class="badge ${statusBadgeClass(i.status)}"><span class="badge-dot"></span>${i.status}</span>
      </div>
    </div>

    <p class="muted" style="font-size:13.5px;line-height:1.6;" class="mb-16">${escapeHtml(i.description)}</p>
    <div class="faint mono mt-8 mb-16" style="font-size:12px;">Asset: ${asset ? escapeHtml(asset.name) + " (" + asset.asset_code + ")" : "—"} · Reported by ${escapeHtml(i.reporter_name || "Unknown")}</div>

    ${i.possible_causes ? `
    <div class="ai-panel mb-16">
      <div class="ai-tag">✨ AI Triage</div>
      <div style="font-size:13px;margin-bottom:8px;"><strong>Possible causes:</strong> ${escapeHtml(i.possible_causes)}</div>
      <div style="font-size:13px;"><strong>Initial checks:</strong> ${escapeHtml(i.initial_checks || "—")}</div>
    </div>` : ""}

    <div class="section-title">Assignment</div>
    <div class="flex gap-8 wrap mb-24">
      <select class="input" style="max-width:240px;" id="assignSelect" ${isAdmin ? "" : "disabled"}>
        <option value="">Unassigned</option>
        ${TECHNICIANS.filter(t => t.role === "technician").map(t => `<option value="${t.id}" ${i.assigned_to === t.id ? "selected" : ""}>${escapeHtml(t.full_name)}</option>`).join("")}
      </select>
      ${isAdmin ? `<button class="btn btn-sm" onclick="assignTechnician('${i.id}')">Save Assignment</button>` : ""}
    </div>

    <div class="section-title">Status Workflow</div>
    <div class="flex gap-8 wrap mb-24">
      ${!canAct ? `<p class="faint" style="font-size:12.5px;">Only the assigned technician or an admin can update this issue.</p>` : ""}
      ${canAct && nextOptions.includes("__RESOLVE__") ? `<button class="btn btn-teal btn-sm" onclick="openResolveForm('${i.id}')">✓ Add Maintenance &amp; Resolve</button>` : ""}
      ${canAct ? nextOptions.filter(s => s !== "__RESOLVE__").map(s => `<button class="btn btn-sm" onclick="transitionIssue('${i.id}','${s}')">${s === "Assigned" ? "Mark Assigned" : "Move to: " + s}</button>`).join("") : ""}
    </div>
    <div id="resolveFormHolder"></div>

    <div class="section-title">Maintenance Records</div>
    <div class="timeline">
      ${(records || []).map(r => `
        <div class="tl-item">
          <div class="tl-action">Maintenance by technician</div>
          <div class="tl-meta">${fmtDateTime(r.performed_at)} · Cost: PKR ${Number(r.cost).toLocaleString()}</div>
          <div class="tl-details">${escapeHtml(r.notes)}${r.parts_used ? " · Parts: " + escapeHtml(r.parts_used) : ""}</div>
        </div>`).join("") || `<p class="muted" style="font-size:13px;">No maintenance recorded yet.</p>`}
    </div>`;
}
function closeIssueModal() { document.getElementById("issueModal").style.display = "none"; }

async function assignTechnician(issueId) {
  const techId = document.getElementById("assignSelect").value || null;
  const { error } = await supabaseClient.from("issues").update({ assigned_to: techId, status: techId ? "Assigned" : "Reported" }).eq("id", issueId);
  if (error) { toast(error.message, "error"); return; }
  toast("Assignment updated.", "success");
  await loadIssues(); renderIssues(); renderStats(); openIssueModal(issueId);
}

async function transitionIssue(issueId, newStatus) {
  const { error } = await supabaseClient.from("issues").update({ status: newStatus }).eq("id", issueId);
  if (error) { toast(error.message, "error"); return; }
  toast(`Issue moved to "${newStatus}".`, "success");
  await loadIssues(); renderIssues(); renderStats(); renderRecentActivity(); openIssueModal(issueId);
}

function openResolveForm(issueId) {
  const holder = document.getElementById("resolveFormHolder");
  holder.innerHTML = `
    <div class="card card-tight mb-24">
      <div class="field"><label>Maintenance notes (required)</label><textarea class="input" id="resNotes" placeholder="What was inspected / fixed"></textarea></div>
      <div class="form-row">
        <div class="field"><label>Parts used</label><input class="input" id="resParts" placeholder="e.g. HDMI cable" /></div>
        <div class="field"><label>Cost (PKR)</label><input class="input" type="number" min="0" step="0.01" id="resCost" value="0" /></div>
      </div>
      <div class="field"><label>Final condition</label>
        <select class="input" id="resCondition"><option>Excellent</option><option selected>Good</option><option>Fair</option><option>Poor</option></select>
      </div>
      <button class="btn btn-teal btn-block" onclick="submitResolve('${issueId}')">Save &amp; Mark Resolved</button>
    </div>`;
}

async function submitResolve(issueId) {
  const notes = document.getElementById("resNotes").value.trim();
  if (!notes) { toast("Maintenance notes are required to resolve an issue.", "error"); return; }
  const i = ISSUES.find(x => x.id === issueId);

  const { error: mErr } = await supabaseClient.from("maintenance_records").insert({
    issue_id: issueId,
    asset_id: i.asset_id,
    technician_id: ME.user.id,
    notes,
    parts_used: document.getElementById("resParts").value.trim() || null,
    cost: parseFloat(document.getElementById("resCost").value || 0),
    final_condition: document.getElementById("resCondition").value,
  });
  if (mErr) { toast(mErr.message, "error"); return; }

  const { error: iErr } = await supabaseClient.from("issues").update({ status: "Resolved" }).eq("id", issueId);
  if (iErr) { toast(iErr.message, "error"); return; }

  toast("Issue resolved and history updated.", "success");
  await Promise.all([loadIssues(), loadAssets()]);
  renderIssues(); renderAssets(); renderStats(); renderRecentActivity();
  openIssueModal(issueId);
}

// ---------------- Realtime ----------------
function subscribeRealtime() {
  supabaseClient.channel("public:issues")
    .on("postgres_changes", { event: "*", schema: "public", table: "issues" }, async () => {
      await loadIssues(); renderIssues(); renderStats(); renderCriticalList();
    }).subscribe();
  supabaseClient.channel("public:assets")
    .on("postgres_changes", { event: "*", schema: "public", table: "assets" }, async () => {
      await loadAssets(); renderAssets(); renderStats();
    }).subscribe();
}

init().then(subscribeRealtime);