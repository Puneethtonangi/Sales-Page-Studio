import { z } from "zod";

export const GenerateRequestSchema = z.object({
  framework: z.enum(["PAS", "AIDA"]),
  brandVoiceSource: z
    .object({
      text: z.string().min(1),
    })
    .optional(),
  product: z.object({
    name: z.string().min(1),
    description: z.string().min(1),
    audience: z.string().min(1),
    painPoints: z.array(z.string()).min(1),
    benefits: z.array(z.string()).min(1),
    testimonials: z
      .array(
        z.object({
          author: z.string().optional(),
          role: z.string().optional(),
          quote: z.string().min(1),
        }),
      )
      .optional()
      .default([]),
  }),
  constraints: z
    .object({
      complianceNotes: z.string().optional(),
      tone: z.string().optional(),
      callToAction: z.string().optional(),
    })
    .optional(),
});

export const RegenerateRequestSchema = z.object({
  framework: z.enum(["PAS", "AIDA"]),
  sectionKey: z.string().min(1),
  currentPage: z.record(z.any()),
  editNotes: z.string().optional().default(""),
  brandVoice: z
    .object({
      summary: z.string().optional(),
      styleRules: z.array(z.string()).optional().default([]),
    })
    .optional(),
});

export const AnalyzeRequestSchema = z.object({
  page: z.record(z.any()),
  checks: z
    .array(
      z.enum([
        "clarity",
        "consistency",
        "compliance",
        "persuasion",
        "readability",
        "brandVoice",
      ]),
    )
    .min(1),
  complianceNotes: z.string().optional(),
});

// Output shape for a Sales Page
export const SalesPageSchema = z.object({
  meta: z.object({
    id: z.string(),
    version: z.number(),
    framework: z.enum(["PAS", "AIDA"]),
    createdAt: z.string(),
    brandVoice: z
      .object({
        summary: z.string(),
        styleRules: z.array(z.string()),
      })
      .optional(),
  }),
  sections: z.object({
    headline: z.string(),
    subheadline: z.string(),
    hero: z.string(),
    problem: z.string().optional(),
    agitation: z.string().optional(),
    solution: z.string().optional(),
    awareness: z.string().optional(),
    interest: z.string().optional(),
    desire: z.string().optional(),
    action: z.string(),
    features: z.array(z.string()),
    benefits: z.array(z.string()),
    socialProof: z.array(z.string()),
    objections: z.array(z.string()),
    faqs: z.array(z.string()),
    compliance: z.array(z.string()).optional(),
  }),
});
