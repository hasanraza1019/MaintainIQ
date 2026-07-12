// =========================================================
// MaintainIQ — AI Issue Triage
//
// Converts a natural-language complaint into structured fields:
// title, category, priority, possible causes, initial checks,
// and a recurring-pattern warning.
//
// IMPORTANT (per hackathon AI safety rules): API keys must never
// live in client code. This file ships with a safe, deterministic
// rule-based engine so the product works out of the box with zero
// secrets in the browser. To upgrade to a real LLM, create a
// Supabase Edge Function ("triage-issue") that holds the API key
// server-side, and flip USE_EDGE_FUNCTION to true below.
// =========================================================

const USE_EDGE_FUNCTION = false; // set true once you deploy a Supabase Edge Function

const TRIAGE_RULES = [
  { keys: ["leak", "water", "dripping", "flood"], category: "Plumbing / Leakage",
    causes: ["Blocked drain line", "Worn seal or gasket", "Cracked pipe or fitting"],
    checks: ["Shut off nearby power if water is near electrical outlets", "Check for the visible source of the leak", "Place a container to contain spread while awaiting inspection"],
    priority: "High" },
  { keys: ["spark", "smoke", "burning smell", "shock", "electric"], category: "Electrical",
    causes: ["Damaged wiring or insulation", "Overloaded circuit", "Faulty component"],
    checks: ["Turn off and unplug the unit immediately", "Do not touch exposed wiring", "Isolate the area until a technician arrives"],
    priority: "Critical" },
  { keys: ["noise", "rattling", "vibration", "grinding"], category: "Mechanical",
    causes: ["Loose or worn component", "Bearing failure", "Foreign object caught in mechanism"],
    checks: ["Power down if noise worsens rapidly", "Note when the noise occurs (startup / continuous / under load)"],
    priority: "Medium" },
  { keys: ["hdmi", "display", "flicker", "screen", "projector", "no signal"], category: "AV Equipment",
    causes: ["Loose or damaged cable", "Outdated driver / firmware", "Failing display panel"],
    checks: ["Reseat all cable connections", "Test with an alternate cable or source", "Restart the device"],
    priority: "Medium" },
  { keys: ["cooling", "not cold", "warm", "ac ", "air condition", "hvac", "compressor"], category: "HVAC",
    causes: ["Low refrigerant", "Dirty filter or coil", "Compressor fault"],
    checks: ["Check and clean/replace the air filter", "Verify thermostat settings", "Inspect for visible ice buildup"],
    priority: "High" },
  { keys: ["broken", "not working", "dead", "no power", "won't turn on"], category: "General Failure",
    causes: ["Power supply failure", "Internal component fault", "Loose connection"],
    checks: ["Confirm power source is active", "Check for tripped breaker or blown fuse"],
    priority: "Medium" },
  { keys: ["crack", "damage", "broken glass", "structural", "unsafe", "collapsing"], category: "Structural / Safety",
    causes: ["Material fatigue", "Impact damage", "Installation defect"],
    checks: ["Restrict access to the area", "Do not use the asset until inspected"],
    priority: "Critical" },
];

function titleCase(s) {
  return s.replace(/\w\S*/g, t => t[0].toUpperCase() + t.slice(1).toLowerCase());
}

function localTriage(complaint, assetContext = {}) {
  const text = complaint.toLowerCase();
  let matched = TRIAGE_RULES.find(r => r.keys.some(k => text.includes(k)));

  if (!matched) {
    matched = { category: "General Maintenance",
      causes: ["Normal wear and tear", "Requires on-site inspection to confirm root cause"],
      checks: ["Visually inspect the asset", "Document any visible abnormality with a photo"],
      priority: "Medium" };
  }

  const words = complaint.trim().split(/\s+/).slice(0, 8).join(" ");
  const title = titleCase(words.replace(/[.?!]+$/, ""));

  const isSafety = matched.priority === "Critical";

  return {
    title: title || "Reported Issue",
    category: matched.category,
    priority: matched.priority,
    possible_causes: matched.causes.join("; "),
    initial_checks: matched.checks.join("; ") +
      (isSafety ? "; Recommend a qualified technician handle this before resuming use." : ""),
    recurring_warning: assetContext.recentIssueCount >= 2
      ? `This asset has had ${assetContext.recentIssueCount} issues recently — consider a full inspection.`
      : null,
    ai_suggested: true,
  };
}

async function edgeFunctionTriage(complaint, assetContext) {
  const { data, error } = await supabase.functions.invoke("triage-issue", {
    body: { complaint, assetContext },
  });
  if (error) throw error;
  return { ...data, ai_suggested: true };
}

// Public entry point used by report.html
async function runAiTriage(complaint, assetContext = {}) {
  try {
    if (USE_EDGE_FUNCTION) return await edgeFunctionTriage(complaint, assetContext);
    // Simulate a brief "thinking" delay so the loading state is visible & honest
    await new Promise(r => setTimeout(r, 650));
    return localTriage(complaint, assetContext);
  } catch (err) {
    console.error("AI triage failed, falling back to rule engine:", err);
    return localTriage(complaint, assetContext);
  }
}