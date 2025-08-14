import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";
import { z } from "zod";

import {
  GenerateRequestSchema,
  RegenerateRequestSchema,
  AnalyzeRequestSchema,
  SalesPageSchema,
} from "./schema.js";
import {
  brandVoiceExtractionPrompt,
  testimonialClusteringPrompt,
  salesPagePASPrompt,
  salesPageAIDAPrompt,
  perSectionRegeneratePrompt,
} from "./prompts.js";
import {
  newPageId,
  saveVersion,
  getLatestVersion,
  diff,
  logEvent,
} from "./db.js";
import { exportToNotion } from "./notion.js";

console.log("Starting Sales Page Studio...");
console.log("OpenAI API Key set:", !!process.env.OPENAI_API_KEY);

const app = express();
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

const limiter = rateLimit({ windowMs: 60_000, max: 60 });
app.use(limiter);

app.use(express.static("public"));

// Add explicit homepage route
app.get("/", (req, res) => {
  res.sendFile("index.html", { root: "./public" });
});

// Helpers
function assertValid(schema, data) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    const err = new Error(`Validation failed: ${issues}`);
    err.status = 400;
    throw err;
  }
  return parsed.data;
}

async function callJSONResponse(prompt) {
  const rsp = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
    response_format: { type: "json_object" },
  });
  const text = rsp.choices[0].message.content;
  return JSON.parse(text);
}

// Route: Generate full sales page
app.post("/api/salespage", async (req, res, next) => {
  try {
    const body = assertValid(GenerateRequestSchema, req.body);

    // Brand voice extraction (optional)
    let brandVoice = undefined;
    if (body.brandVoiceSource?.text) {
      const bvJSON = await callJSONResponse(
        brandVoiceExtractionPrompt({ text: body.brandVoiceSource.text }),
      );
      brandVoice = bvJSON;
    }

    // Testimonial clustering -> social proof input
    let testimonialClusters = undefined;
    if (body.product.testimonials?.length) {
      testimonialClusters = await callJSONResponse(
        testimonialClusteringPrompt(body.product.testimonials),
      );
    }

    const base = {
      product: body.product,
      brandVoice,
      constraints: body.constraints,
    };

    const prompt =
      body.framework === "PAS"
        ? salesPagePASPrompt(base)
        : salesPageAIDAPrompt(base);

    const sections = await callJSONResponse(prompt);

    // Ensure all required fields are present with fallbacks
    const requiredFields = {
      headline: sections.headline || `Transform Your Business with ${body.product.name}`,
      subheadline: sections.subheadline || `The solution you've been looking for`,
      hero: sections.hero || `Discover how ${body.product.name} can revolutionize your approach.`,
      action: sections.action || body.constraints?.callToAction || "Get Started Today",
      features: Array.isArray(sections.features) ? sections.features : ["Feature 1", "Feature 2", "Feature 3"],
      benefits: Array.isArray(sections.benefits) ? sections.benefits : body.product.benefits || ["Benefit 1", "Benefit 2"],
      socialProof: Array.isArray(sections.socialProof) ? sections.socialProof : ["Great product!", "Highly recommended!"],
      objections: Array.isArray(sections.objections) ? sections.objections : ["Common concern addressed", "Risk-free guarantee"],
      faqs: Array.isArray(sections.faqs) ? sections.faqs : ["Q: How does it work? A: Simple and effective", "Q: Is it guaranteed? A: Yes, 100%"]
    };

    // Merge with generated sections, keeping generated content when available
    Object.assign(sections, requiredFields, sections);

    // If clusters generated, flatten representative quotes into socialProof
    if (testimonialClusters?.clusters?.length) {
      const quotes = testimonialClusters.clusters.flatMap((c) =>
        c.quotes.slice(0, 2),
      );
      if (Array.isArray(sections.socialProof)) {
        sections.socialProof = [...quotes, ...sections.socialProof].slice(0, 8);
      } else {
        sections.socialProof = quotes.slice(0, 8);
      }
    }

    // Build final page object
    const page = {
      meta: {
        id: newPageId(),
        version: 1,
        framework: body.framework,
        createdAt: new Date().toISOString(),
        brandVoice,
      },
      sections,
    };

    // Validate against SalesPageSchema
    const validPage = assertValid(SalesPageSchema, page);

    // Persist version (now async)
    await saveVersion({
      pageId: validPage.meta.id,
      version: validPage.meta.version,
      framework: validPage.meta.framework,
      content: validPage,
    });

    await logEvent({
      pageId: validPage.meta.id,
      event: "generate",
      metadata: { framework: body.framework },
    });

    res.json({ ok: true, page: validPage });
  } catch (err) {
    next(err);
  }
});

// Route: Regenerate one section
app.post("/api/regenerate", async (req, res, next) => {
  try {
    const body = assertValid(RegenerateRequestSchema, req.body);
    const latest = await getLatestVersion(body.currentPage?.meta?.id);
    const framework = body.framework || latest?.framework || "PAS";

    const prompt = perSectionRegeneratePrompt({
      framework,
      sectionKey: body.sectionKey,
      currentPage: body.currentPage,
      editNotes: body.editNotes || "",
      brandVoice: body.brandVoice || body.currentPage?.meta?.brandVoice,
    });

    const newSection = await callJSONResponse(prompt);

    // Merge into current page
    const updated = JSON.parse(JSON.stringify(body.currentPage));
    updated.sections = { ...updated.sections, ...newSection };
    updated.meta.version = (updated.meta.version || 1) + 1;

    // Validate
    const validUpdated = assertValid(SalesPageSchema, updated);

    // Persist new version (now async)
    await saveVersion({
      pageId: validUpdated.meta.id,
      version: validUpdated.meta.version,
      framework: validUpdated.meta.framework,
      content: validUpdated,
    });

    const old = latest?.content || body.currentPage;
    const changes = diff(old, validUpdated);

    await logEvent({
      pageId: validUpdated.meta.id,
      event: "regenerate",
      metadata: { sectionKey: body.sectionKey },
    });

    res.json({ ok: true, page: validUpdated, changes });
  } catch (err) {
    next(err);
  }
});

// Route: Analyze page
app.post("/api/analyze", async (req, res, next) => {
  try {
    const body = assertValid(AnalyzeRequestSchema, req.body);
    // Lazy import to avoid circular
    const { analyzePage } = await import("./analyze.js");
    const report = await analyzePage({
      page: body.page,
      checks: body.checks,
      complianceNotes: body.complianceNotes,
    });

    await logEvent({
      pageId: body.page?.meta?.id,
      event: "analyze",
      metadata: { checks: body.checks },
    });

    res.json({ ok: true, report });
  } catch (err) {
    next(err);
  }
});

// Utility: Notion export (GET for demo simplicity)
app.get("/api/export/notion/:pageId", async (req, res, next) => {
  try {
    const latest = await getLatestVersion(req.params.pageId);
    if (!latest) {
      const err = new Error("Page not found");
      err.status = 404;
      throw err;
    }
    const result = await exportToNotion({ page: latest.content });
    await logEvent({
      pageId: req.params.pageId,
      event: "export_notion",
      metadata: {},
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    ok: false,
    error: err.message || "Internal Server Error",
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Sales Page Studio running at http://0.0.0.0:${PORT}`);
});
