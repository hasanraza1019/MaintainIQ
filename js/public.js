// =========================================================
// MaintainIQ — Public asset page
// =========================================================

let CURRENT_ASSET = null;
let AI_RESULT = null;

async function initPublicPage() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const body = document.getElementById("pageBody");

  if (!code) {
    body.innerHTML = notFoundHtml("No asset code was provided.");
    return;
  }

  const { data, error } = await supabaseClient
    .from("public_assets_view")
    .select("*")
    .eq("asset_code", code)
    .maybeSingle();

  if (error || !data) {
    body.innerHTML = notFoundHtml(`No asset found for code "${escapeHtml(code)}".`);
    return;
  }

  CURRENT_ASSET = data;
  renderAssetPage();
}

function notFoundHtml(message) {
  return `
    <div class="empty-state">
      <h3>Asset not found</h3>
      <p>${message}</p>
    </div>`;
}

function renderAssetPage() {
  const a = CURRENT_ASSET;
  const isRetired = a.status === "Retired";

  document.getElementById("pageBody").innerHTML = `
    <div class="nameplate mb-24">
      <div class="faint" style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;">${escapeHtml(a.category)}</div>
      <h1 style="font-size:24px;margin-top:6px;">${escapeHtml(a.name)}</h1>
      <div class="mono muted mt-8" style="font-size:13px;">${escapeHtml(a.asset_code)} · ${escapeHtml(a.location)}</div>

      <div class="flex gap-8 mt-16 wrap">
        <span class="badge ${statusBadgeClass(a.status)}"><span class="badge-dot"></span>${a.status}</span>
        <span class="pill">Condition: ${a.condition}</span>
      </div>

      ${isRetired ? `<div class="mt-16" style="font-size:13px;color:#FF8A93;">This asset has been retired and is no longer in active service.</div>` : ""}

      <div class="grid-2 mt-24" style="gap:14px;">
        <div class="card card-tight">
          <div class="faint" style="font-size:11px;text-transform:uppercase;">Last Service</div>
          <div style="margin-top:4px;font-weight:600;">${fmtDate(a.last_service_date)}</div>
        </div>
        <div class="card card-tight">
          <div class="faint" style="font-size:11px;text-transform:uppercase;">Next Service</div>
          <div style="margin-top:4px;font-weight:600;">${fmtDate(a.next_service_date)}</div>
        </div>
      </div>
    </div>

    <div class="section-title">Recent Activity</div>
    <div class="timeline mb-24" id="publicHistory"><p class="muted" style="font-size:13px;">Loading...</p></div>

    ${!isRetired ? `
    <button class="btn btn-primary btn-block" id="reportToggleBtn" onclick="toggleReportForm()">⚠ Report an Issue</button>
    <div id="reportFormHolder" class="mt-24"></div>` : ""}
  `;

  loadPublicHistory();
}

async function loadPublicHistory() {
  const { data } = await supabaseClient
    .from("public_asset_history_view")
    .select("*")
    .eq("asset_id", CURRENT_ASSET.id)
    .order("created_at", { ascending: false })
    .limit(6);

  const el = document.getElementById("publicHistory");
  if (!data || !data.length) { el.innerHTML = `<p class="muted" style="font-size:13px;">No recent activity.</p>`; return; }
  el.innerHTML = data.map(h => `
    <div class="tl-item">
      <div class="tl-action">${escapeHtml(h.action)}</div>
      <div class="tl-meta">${timeAgo(h.created_at)}</div>
    </div>`).join("");
}

function toggleReportForm() {
  const holder = document.getElementById("reportFormHolder");
  if (holder.innerHTML.trim()) { holder.innerHTML = ""; return; }
  AI_RESULT = null;

  holder.innerHTML = `
    <div class="card">
      <div class="section-title">Describe the Problem</div>
      <div class="field">
        <label>What's wrong?</label>
        <textarea class="input" id="complaintText" placeholder="e.g. The projector display is flickering and sometimes does not detect HDMI."></textarea>
      </div>
      <div class="form-row">
        <div class="field"><label>Your name</label><input class="input" id="reporterName" placeholder="Optional" /></div>
        <div class="field"><label>Contact (phone/email)</label><input class="input" id="reporterContact" placeholder="Optional" /></div>
      </div>
      <button class="btn btn-teal btn-block" id="aiBtn" onclick="requestAiTriage()">✨ Get AI Suggestions</button>
      <div id="aiResultHolder" class="mt-16"></div>
    </div>`;
}

async function requestAiTriage() {
  const complaint = document.getElementById("complaintText").value.trim();
  if (!complaint) { toast("Please describe the problem first.", "error"); return; }

  const btn = document.getElementById("aiBtn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Analyzing...`;

  // recent issue count on this asset (for the recurring-pattern warning)
  const { count } = await supabaseClient.from("issues").select("id", { count: "exact", head: true }).eq("asset_id", CURRENT_ASSET.id);

  let result;
  try {
    result = await runAiTriage(complaint, { recentIssueCount: count || 0 });
  } catch (e) {
    toast("AI is unavailable right now — you can still submit manually.", "error");
    result = { title: complaint.slice(0, 60), category: "General", priority: "Medium", possible_causes: "", initial_checks: "", ai_suggested: false };
  }

  AI_RESULT = result;
  btn.style.display = "none";
  renderAiResultForm(complaint);
}

function renderAiResultForm(complaint) {
  const r = AI_RESULT;
  document.getElementById("aiResultHolder").innerHTML = `
    <div class="ai-panel mb-16">
      <div class="ai-tag">✨ AI Suggestion — review &amp; edit before submitting</div>
      <div class="field"><label>Title</label><input class="input" id="fTitle" value="${escapeHtml(r.title)}" /></div>
      <div class="form-row">
        <div class="field"><label>Category</label><input class="input" id="fCategory" value="${escapeHtml(r.category)}" /></div>
        <div class="field"><label>Priority</label>
          <select class="input" id="fPriority">
            ${["Low","Medium","High","Critical"].map(p => `<option ${p === r.priority ? "selected" : ""}>${p}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field"><label>Possible causes</label><textarea class="input" id="fCauses">${escapeHtml(r.possible_causes || "")}</textarea></div>
      <div class="field"><label>Initial safety checks</label><textarea class="input" id="fChecks">${escapeHtml(r.initial_checks || "")}</textarea></div>
      ${r.recurring_warning ? `<div class="field-error">⚠ ${escapeHtml(r.recurring_warning)}</div>` : ""}
      ${r.priority === "Critical" ? `<div class="field-error">⚠ This looks safety-critical. A qualified technician should assess it before the asset is used again.</div>` : ""}
    </div>
    <button class="btn btn-primary btn-block" onclick="submitIssue('${escapeHtml(complaint).replace(/'/g, "&#39;")}')">Submit Report</button>
  `;
}

async function submitIssue(originalComplaint) {
  const title = document.getElementById("fTitle").value.trim();
  const category = document.getElementById("fCategory").value.trim();
  const priority = document.getElementById("fPriority").value;
  const causes = document.getElementById("fCauses").value.trim();
  const checks = document.getElementById("fChecks").value.trim();

  const edited = AI_RESULT && (title !== AI_RESULT.title || category !== AI_RESULT.category || priority !== AI_RESULT.priority);

  const { data, error } = await supabaseClient.from("issues").insert({
    asset_id: CURRENT_ASSET.id,
    title: title || originalComplaint.slice(0, 60),
    description: originalComplaint,
    category: category || "General",
    priority,
    possible_causes: causes || null,
    initial_checks: checks || null,
    ai_suggested: !!(AI_RESULT && AI_RESULT.ai_suggested),
    ai_edited: !!edited,
    reporter_name: document.getElementById("reporterName").value.trim() || "Anonymous",
    reporter_contact: document.getElementById("reporterContact").value.trim() || null,
  }).select().single();

  if (error) { toast("Could not submit report: " + error.message, "error"); return; }

  document.getElementById("reportFormHolder").innerHTML = `
    <div class="card" style="text-align:center;">
      <div style="font-size:32px;">✅</div>
      <h3 class="mt-8">Report submitted</h3>
      <p class="muted mt-8" style="font-size:13.5px;">Reference number</p>
      <p class="mono" style="font-size:18px;color:var(--teal);font-weight:700;">${data.issue_number}</p>
      <p class="muted mt-16" style="font-size:12.5px;">Save this number to check on progress with facility staff.</p>
    </div>`;
  toast("Issue reported successfully.", "success");
}

initPublicPage();