// Stub for Notion export. In production, integrate official Notion SDK.
// This returns a plain object emulating an export result.

export async function exportToNotion({ page }) {
  // Map sections into a basic Notion-like object
  const content = [
    { type: "heading_1", text: page.sections.headline || "" },
    { type: "heading_3", text: page.sections.subheadline || "" },
    { type: "paragraph", text: page.sections.hero || "" },
  ];

  // Add lists for features/benefits/social proof
  for (const [k, v] of Object.entries(page.sections)) {
    if (Array.isArray(v) && v.length) {
      content.push({ type: "heading_2", text: k });
      v.forEach((item) =>
        content.push({ type: "bulleted_list_item", text: item }),
      );
    }
  }

  return {
    ok: true,
    notionPageId: "stub-" + (page.meta?.id || "noid"),
    content,
  };
}
