export const brandVoiceExtractionPrompt = ({ text }) => `
You are a brand voice analyst. Analyze the provided text and return:
- summary: 2-3 sentences capturing voice and tone.
- styleRules: 5-8 bullet rules (syntax, vocabulary, pacing, formality, sentence length, rhetorical patterns).
Return strictly JSON: { "summary": string, "styleRules": string[] }.
Text:
"""${text}"""
`;

export const testimonialClusteringPrompt = (testimonials) => `
You cluster testimonials by theme for a sales page's social proof section.
Group into 3-5 clusters with titles and representative quotes.
Return strictly JSON:
{
  "clusters": [
    { "title": string, "quotes": string[] }
  ]
}
Testimonials:
${JSON.stringify(testimonials, null, 2)}
`;

export const salesPagePASPrompt = ({ product, brandVoice, constraints }) => `
You are a senior direct-response copywriter. Create a PAS-structured sales page.

REQUIRED: Return JSON with ALL these fields:
{
  "headline": "Main attention-grabbing headline",
  "subheadline": "Supporting subheadline",
  "hero": "1-2 sentence hero description",
  "problem": "Problem identification section",
  "agitation": "Problem agitation section",
  "solution": "Solution presentation section",
  "features": ["feature 1", "feature 2", "feature 3"],
  "benefits": ["benefit 1", "benefit 2", "benefit 3"],
  "socialProof": ["testimonial 1", "testimonial 2"],
  "objections": ["objection handling 1", "objection handling 2"],
  "faqs": ["Q: Question? A: Answer", "Q: Question? A: Answer"],
  "action": "Clear call-to-action statement"
}

Include compliance array if constraints provided.
Match brand voice style rules if provided.

Context:
Product: ${JSON.stringify(product)}
BrandVoice: ${JSON.stringify(brandVoice || {})}
Constraints: ${JSON.stringify(constraints || {})}
`;

export const salesPageAIDAPrompt = ({ product, brandVoice, constraints }) => `
You are a senior direct-response copywriter. Create an AIDA-structured sales page.

REQUIRED: Return JSON with ALL these fields:
{
  "headline": "Main attention-grabbing headline",
  "subheadline": "Supporting subheadline", 
  "hero": "1-2 sentence hero description",
  "awareness": "Attention-grabbing awareness section",
  "interest": "Interest-building section",
  "desire": "Desire-creation section",
  "features": ["feature 1", "feature 2", "feature 3"],
  "benefits": ["benefit 1", "benefit 2", "benefit 3"],
  "socialProof": ["testimonial 1", "testimonial 2"],
  "objections": ["objection handling 1", "objection handling 2"],
  "faqs": ["Q: Question? A: Answer", "Q: Question? A: Answer"],
  "action": "Clear call-to-action statement"
}

Include compliance array if constraints provided.
Match brand voice style rules if provided.

Context:
Product: ${JSON.stringify(product)}
BrandVoice: ${JSON.stringify(brandVoice || {})}
Constraints: ${JSON.stringify(constraints || {})}
`;

export const perSectionRegeneratePrompt = ({
  framework,
  sectionKey,
  currentPage,
  editNotes,
  brandVoice,
}) => `
You will regenerate a single section of a ${framework} sales page.
- Only return the new value for "${sectionKey}" as JSON: { "${sectionKey}": string | string[] }.
- Respect brand voice and any edit notes.
- Preserve factual details in other sections.
- For list sections (features, benefits, socialProof, objections, faqs), return an array.

EditNotes: ${editNotes || ""}

BrandVoice:
${JSON.stringify(brandVoice || {}, null, 2)}

CurrentPage:
${JSON.stringify(currentPage.sections || {}, null, 2)}
`;

export const analysisPrompt = ({ page, checks, complianceNotes }) => `
You are a conversion and compliance analyst. Evaluate the sales page against selected checks:
Checks: ${checks.join(", ")}
ComplianceNotes: ${complianceNotes || "None"}

Return strictly JSON:
{
  "scores": { "<check>": number(1-10) },
  "findings": { "<check>": string[] },
  "recommendations": string[],
  "readability": { "gradeLevel": number, "notes": string }
}

Page:
${JSON.stringify(page.sections, null, 2)}
`;
