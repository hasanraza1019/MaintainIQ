// =========================================================
// MaintainIQ — QR helpers
// Uses the QRCode.js CDN library (loaded in HTML via <script>)
// Each asset's QR encodes ONLY its safe public URL — never
// private notes, costs, or internal identifiers.
// =========================================================

function publicAssetUrl(assetCode) {
  const base = window.location.origin + window.location.pathname.replace(/[^/]+$/, "");
  return `${base}public.html?code=${encodeURIComponent(assetCode)}`;
}

function renderQrInto(containerEl, text, size = 176) {
  containerEl.innerHTML = "";
  // eslint-disable-next-line no-undef
  new QRCode(containerEl, {
    text,
    width: size,
    height: size,
    colorDark: "#0D1512",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.M,
  });
}

function downloadQrPng(containerEl, filename) {
  const img = containerEl.querySelector("img") || containerEl.querySelector("canvas");
  const url = img.tagName === "IMG" ? img.src : img.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

function buildLabelHtml(asset, qrDataUrl) {
  return `
    <div style="width:340px;padding:18px;border:2px solid #0D1512;border-radius:12px;font-family:Arial,sans-serif;background:#fff;color:#0D1512;">
      <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#666;">MaintainIQ Asset Tag</div>
      <div style="font-size:17px;font-weight:700;margin:4px 0 2px;">${escapeHtml(asset.name)}</div>
      <div style="font-size:12px;color:#444;margin-bottom:10px;">${escapeHtml(asset.asset_code)} · ${escapeHtml(asset.location)}</div>
      <img src="${qrDataUrl}" style="width:120px;height:120px;" />
      <div style="font-size:10px;color:#777;margin-top:8px;">Scan to view status &amp; report an issue</div>
    </div>`;
}