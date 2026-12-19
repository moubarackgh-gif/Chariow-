import { GoogleGenAI } from "@google/genai";

export interface TextGenerationRequest {
  prompt: string;
  systemInstruction: string;
  weight: "light" | "medium" | "long";
}

export interface TextGenerationResponse {
  text: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicroUsd: number;
}

export interface ImageGenerationRequest {
  prompt: string;
  aspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
  sourceImageBase64?: string | null;
  sourceMimeType?: string | null;
}

export interface ImageGenerationResponse {
  dataUrl: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costMicroUsd: number;
}

const GEMINI_TEXT_MODEL = "gemini-helium";
const GEMINI_IMAGE_MODEL = "gemini-3.1-flash-lite-image";

let cachedClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
    });
  }
  return cachedClient;
}

export function getActiveAiProvider(): string {
  return (process.env.AI_PROVIDER || "gemini").toLowerCase();
}

export function hasProviderKey(): boolean {
  const provider = getActiveAiProvider();
  if (provider === "gemini") return Boolean(process.env.GEMINI_API_KEY);
  return false;
}

export async function generateTextWithProvider(
  req: TextGenerationRequest
): Promise<TextGenerationResponse> {
  const provider = getActiveAiProvider();
  if (provider !== "gemini") {
    throw new Error(`PROVIDER_NOT_CONFIGURED:${provider}`);
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("API_KEY_MISSING");
  }

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: GEMINI_TEXT_MODEL,
    input: req.prompt,
    system_instruction: req.systemInstruction,
    generation_config: {
      thinking_level: req.weight === "long" ? "medium" : "low",
    },
    store: false,
  });

  const text = (interaction.output_text ?? "").trim();
  if (!text) throw new Error("EMPTY_OUTPUT");

  const inputTokens = Math.ceil((req.systemInstruction.length + req.prompt.length) / 4);
  const outputTokens = Math.ceil(text.length / 4);
  // Estimation prudente Gemini Flash / Helium (~$0.15/1M E, ~$0.60/1M S)
  const costMicroUsd = Math.max(50, Math.round(inputTokens * 0.15 + outputTokens * 0.6));

  return {
    text,
    provider: "gemini",
    model: GEMINI_TEXT_MODEL,
    inputTokens,
    outputTokens,
    costMicroUsd,
  };
}

export async function generateImageWithProvider(
  req: ImageGenerationRequest
): Promise<ImageGenerationResponse> {
  if (process.env.IMAGE_AI_ENABLED !== "true") {
    throw new Error("IMAGE_AI_DISABLED");
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("API_KEY_MISSING");
  }

  const ai = getGeminiClient();
  const inputPayload =
    req.sourceImageBase64 && req.sourceMimeType
      ? [
          {
            type: "image" as const,
            data: req.sourceImageBase64,
            mime_type: req.sourceMimeType,
          },
          { type: "text" as const, text: req.prompt },
        ]
      : `${req.prompt}. Visuel commercial propre, lumière naturelle, sans texte ni filigrane.`;

  const interaction = await ai.interactions.create({
    model: GEMINI_IMAGE_MODEL,
    input: inputPayload,
    response_format: {
      type: "image",
      aspect_ratio: req.aspectRatio,
    },
    store: false,
  });

  const outImg = interaction.output_image;
  if (!outImg?.data) throw new Error("EMPTY_IMAGE");

  const mimeType = outImg.mime_type || "image/png";
  // Estimation prudente alignée sur la grille officielle ai.google.dev (1K ~0.067$)
  const costMicroUsd = req.sourceImageBase64 ? 75_000 : 67_000;

  return {
    dataUrl: `data:${mimeType};base64,${outImg.data}`,
    provider: "gemini",
    model: GEMINI_IMAGE_MODEL,
    inputTokens: req.sourceImageBase64 ? 1120 : 80,
    outputTokens: 1120,
    costMicroUsd,
  };
}
