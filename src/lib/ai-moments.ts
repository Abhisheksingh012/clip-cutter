import { GoogleGenerativeAI } from "@google/generative-ai";
import { TranscriptSegment, DetectedMoment } from "@/types";
import { retryWithBackoff, ExternalAPIError } from "./error-handler";
import { logger } from "./logger";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY || "");

export async function detectMoments(
  segments: TranscriptSegment[]
): Promise<DetectedMoment[]> {
  if (!process.env.GOOGLE_GEMINI_API_KEY) {
    throw new Error("GOOGLE_GEMINI_API_KEY is not set");
  }

  const transcriptText = segments
    .map(
      (seg) => `[${formatTime(seg.start)} - ${formatTime(seg.end)}] ${seg.text}`
    )
    .join("\n");

  const prompt = `Analyze the following video transcript and identify 3-5 key moments that would make engaging short clips. 
Each moment should be:
- A complete thought or topic (not cut off mid-sentence)
- Between 30 seconds and 3 minutes long
- Engaging and shareable
- Have a clear beginning and end

For each moment, generate a title that is:
- 5-8 words maximum
- Attention-grabbing and shareable
- Optimized for social media (YouTube, TikTok, Instagram)
- Include a hook or question if appropriate
- No emojis (keep it clean for video titles)
- Viral-worthy and clickable

Return your response as a JSON array of objects with this exact structure:
[
  {
    "startTime": <number in seconds>,
    "endTime": <number in seconds>,
    "title": "<social-media-optimized title: 5-8 words, engaging, shareable>",
    "description": "<brief description of why this is a key moment>"
  }
]

Transcript:
${transcriptText}

Return ONLY the JSON array, no other text.`;

  const model = genAI.getGenerativeModel({
    model: "models/gemini-2.5-flash-lite",
    systemInstruction:
      "You are an expert at analyzing video content and identifying the most engaging moments. You are also an expert at creating viral, social-media-optimized titles that are attention-grabbing and shareable. Always respond with valid JSON only, no markdown code blocks, no explanations, just the JSON array.",
    generationConfig: {
      temperature: 0.8,
    },
  });

  try {
    const result = await retryWithBackoff(
      async () => {
        logger.debug("Calling Google Gemini API for moment detection", {
          segmentCount: segments.length,
          transcriptLength: transcriptText.length,
        });
        return await model.generateContent(prompt);
      },
      {
        maxRetries: 3,
        initialDelay: 1000,
        retryableErrors: (error) => {
          if (error instanceof Error) {
            return (
              error.message.includes("429") ||
              error.message.includes("rate limit") ||
              error.message.includes("ECONNRESET") ||
              error.message.includes("ETIMEDOUT")
            );
          }
          return false;
        },
      }
    );

    const response = result.response;
    const content = response.text();

    if (!content) {
      throw new ExternalAPIError(
        "Google Gemini",
        "No response content received"
      );
    }

    logger.debug("Received response from Google Gemini", {
      contentLength: content.length,
    });

    try {
      const jsonContent = content
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();
      const moments: DetectedMoment[] = JSON.parse(jsonContent);

      if (!Array.isArray(moments)) {
        throw new ExternalAPIError(
          "Google Gemini",
          "Response is not an array",
          { content }
        );
      }

      const validMoments = moments.filter(
        (m) => m.startTime != null && m.endTime != null && m.title
      );

      logger.info("Successfully detected moments", {
        totalMoments: moments.length,
        validMoments: validMoments.length,
      });

      return validMoments;
    } catch (error) {
      logger.error("Error parsing Google Gemini API response", error, {
        content: content.substring(0, 500),
      });
      throw new ExternalAPIError(
        "Google Gemini",
        `Failed to parse JSON response: ${
          error instanceof Error ? error.message : "Unknown error"
        }`,
        { content: content.substring(0, 500) }
      );
    }
  } catch (error) {
    if (error instanceof ExternalAPIError) {
      throw error;
    }
    logger.error("Google Gemini API call failed", error);
    throw new ExternalAPIError(
      "Google Gemini",
      error instanceof Error ? error.message : "Unknown error",
      error
    );
  }
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
