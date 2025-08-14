const el = (id) => document.getElementById(id);

let currentPage = null;

function setStatus(msg, cls = "status-ok") {
  const s = el("status");
  s.textContent = msg;
  s.className = cls;
}

function parseLines(text) {
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseTestimonials(text) {
  const lines = parseLines(text);
  const items = [];
  for (const line of lines) {
    try {
      items.push(JSON.parse(line));
    } catch {
      /* ignore */
    }
  }
  return items;
}

function sectionKeysByFramework(framework) {
  if (framework === "PAS") {
    return [
      "headline",
      "subheadline",
      "hero",
      "problem",
      "agitation",
      "solution",
      "features",
      "benefits",
      "socialProof",
      "objections",
      "faqs",
      "action",
      "compliance",
    ];
  }
  return [
    "headline",
    "subheadline",
    "hero",
    "awareness",
    "interest",
    "desire",
    "features",
    "benefits",
    "socialProof",
    "objections",
    "faqs",
    "action",
    "compliance",
  ];
}

function renderPage(page) {
  currentPage = page;
  el("analyzeBtn").disabled = !page;
  el("exportNotionBtn").disabled = !page;

  el("pageMeta").innerHTML = `
    <div>Page ID: <span class="code">${page.meta.id}</span></div>
    <div>Version: ${page.meta.version} · Framework: ${page.meta.framework} · Created: ${new Date(page.meta.createdAt).toLocaleString()}</div>
  `;

  const container = el("sections");
  container.innerHTML = "";

  const keys = sectionKeysByFramework(page.meta.framework);
  for (const key of keys) {
    const value = page.sections[key];
    if (value === undefined) continue;

    const card = document.createElement("div");
    card.className = "section-card";

    const header = document.createElement("div");
    header.className = "section-header";
    header.innerHTML = `
      <div class="section-title">${key}</div>
      <div class="section-actions">
        <button class="btn" data-action="regenerate" data-key="${key}">Regenerate</button>
        <button class="btn btn-danger" data-action="copy" data-key="${key}">Copy</button>
      </div>
    `;

    const body = document.createElement("div");
    if (Array.isArray(value)) {
      body.innerHTML = `<ul>${value.map((v) => `<li>${escapeHtml(v)}</li>`).join("")}</ul>`;
    } else {
      body.innerHTML = `<div>${escapeHtml(value)}</div>`;
    }

    card.appendChild(header);
    card.appendChild(body);
    container.appendChild(card);
  }

  container.addEventListener("click", onSectionAction);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function generate() {
  setStatus("Generating...", "status-busy");
  const framework = el("framework").value;
  const generateBtn = el("generateBtn");
  const originalText = generateBtn.textContent;
  generateBtn.disabled = true;
  generateBtn.textContent = "Generating...";

  const payload = {
    framework,
    brandVoiceSource: el("brandVoiceText").value.trim()
      ? { text: el("brandVoiceText").value.trim() }
      : undefined,
    product: {
      name: el("productName").value.trim(),
      description: el("productDesc").value.trim(),
      audience: el("productAudience").value.trim(),
      painPoints: parseLines(el("productPainPoints").value),
      benefits: parseLines(el("productBenefits").value),
      testimonials: parseTestimonials(el("productTestimonials").value),
    },
    constraints: {
      complianceNotes: el("complianceNotes").value.trim() || undefined,
      tone: el("tone").value.trim() || undefined,
      callToAction: el("cta").value.trim() || undefined,
    },
  };

  try {
    const rsp = await fetch("/api/salespage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await rsp.json();
    if (!json.ok) throw new Error(json.error || "Unknown error");
    renderPage(json.page);
    setStatus("Generated page successfully.");
  } catch (err) {
    console.error(err);
    setStatus(`❌ Error: ${err.message}`, "status-error");
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = originalText;
  }
}

async function analyze() {
  if (!currentPage) return;
  setStatus("Analyzing...", "status-busy");
  try {
    const rsp = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        page: currentPage,
        checks: [
          "clarity",
          "consistency",
          "compliance",
          "persuasion",
          "readability",
          "brandVoice",
        ],
        complianceNotes: currentPage.sections.compliance?.join("\n") || "",
      }),
    });
    const json = await rsp.json();
    if (!json.ok) throw new Error(json.error || "Analyze failed");
    const report = json.report;
    alert(
      `Scores: ${JSON.stringify(report.scores, null, 2)}\n\n` +
        `Recommendations:\n- ${report.recommendations.join("\n- ")}\n\n` +
        `Readability: Grade ${report.readability.gradeLevel} — ${report.readability.notes}`,
    );
    setStatus("Analysis complete.");
  } catch (err) {
    console.error(err);
    setStatus(`Error: ${err.message}`, "status-error");
  }
}

async function exportNotion() {
  if (!currentPage) return;
  setStatus("Exporting to Notion...", "status-busy");
  try {
    const rsp = await fetch(`/api/export/notion/${currentPage.meta.id}`);
    const json = await rsp.json();
    if (!json.ok) throw new Error("Export failed");
    alert(`Exported to Notion (stub): ${json.notionPageId}`);
    setStatus("Export complete.");
  } catch (err) {
    console.error(err);
    setStatus(`Error: ${err.message}`, "status-error");
  }
}

async function onSectionAction(e) {
  const btn = e.target.closest("button");
  if (!btn) return;
  const action = btn.dataset.action;
  const key = btn.dataset.key;
  if (!action || !key) return;

  if (action === "copy") {
    const val = currentPage.sections[key];
    const text = Array.isArray(val) ? val.join("\n") : val;
    await navigator.clipboard.writeText(text);
    setStatus(`Copied ${key}.`);
    return;
  }

  if (action === "regenerate") {
    const notes = prompt(`Regenerate "${key}": Add any edit notes (optional)`);
    await regenerateSection(key, notes || "");
  }
}

async function regenerateSection(sectionKey, editNotes) {
  setStatus(`Regenerating ${sectionKey}...`, "status-busy");
  const framework = currentPage.meta.framework;
  const payload = {
    framework,
    sectionKey,
    currentPage,
    editNotes,
    brandVoice: currentPage.meta.brandVoice || undefined,
  };

  try {
    const rsp = await fetch("/api/regenerate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await rsp.json();
    if (!json.ok) throw new Error(json.error || "Regenerate failed");
    renderPage(json.page);
    if (json.changes?.length) {
      console.log("Diff:", json.changes);
    }
    setStatus(`Regenerated ${sectionKey}.`);
  } catch (err) {
    console.error(err);
    setStatus(`Error: ${err.message}`, "status-error");
  }
}

el("generateBtn").addEventListener("click", generate);
el("analyzeBtn").addEventListener("click", analyze);
el("exportNotionBtn").addEventListener("click", exportNotion);