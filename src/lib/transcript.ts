import { AssemblyAI } from "assemblyai";
import { TranscriptSegment } from "@/types";
import ffmpeg from "fluent-ffmpeg";
import fs from "fs/promises";
import path from "path";
import { retryWithBackoff, ExternalAPIError } from "./error-handler";
import { logger } from "./logger";

const client = new AssemblyAI({
  apiKey: process.env.ASSEMBLYAI_API_KEY || "",
});

async function extractAudio(videoPath: string): Promise<string> {
  const audioPath = videoPath.replace(/\.[^/.]+$/, "_audio.mp3");
  const audioDir = path.dirname(audioPath);

  await fs.mkdir(audioDir, { recursive: true });

  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .output(audioPath)
      .audioCodec("libmp3lame")
      .on("end", () => resolve(audioPath))
      .on("error", (err) => reject(err))
      .run();
  });
}

export async function generateTranscript(
  videoPath: string
): Promise<TranscriptSegment[]> {
  if (!process.env.ASSEMBLYAI_API_KEY) {
    throw new Error("ASSEMBLYAI_API_KEY is not set");
  }

  logger.info("Starting transcript generation", { videoPath });

  try {
    logger.debug("Extracting audio from video");
    const audioPath = await extractAudio(videoPath);
    logger.debug("Audio extracted", { audioPath });

    logger.debug("Uploading audio to AssemblyAI");
    const audioFile = await fs.readFile(audioPath);

    const uploadUrl = await retryWithBackoff(
      async () => {
        return await client.files.upload(audioFile);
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

    logger.debug("Audio uploaded to AssemblyAI", { uploadUrl });

    logger.debug("Starting transcription");
    const transcript = await retryWithBackoff(
      async () => {
        return await client.transcripts.transcribe({
          audio: uploadUrl,
        });
      },
      {
        maxRetries: 3,
        initialDelay: 2000,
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

    logger.info("Transcription completed", {
      wordCount: transcript.words?.length || 0,
      duration: transcript.audio_duration,
    });

    try {
      await fs.unlink(audioPath);
      logger.debug("Cleaned up temporary audio file");
    } catch (err) {
      logger.warn("Failed to cleanup audio file", {
        error:
          err instanceof Error ? { name: err.name, message: err.message } : err,
        audioPath,
      });
    }

    const segments: TranscriptSegment[] = [];

    if (transcript.words && transcript.words.length > 0) {
      const wordsPerSegment = 12;
      for (let i = 0; i < transcript.words.length; i += wordsPerSegment) {
        const wordGroup = transcript.words.slice(i, i + wordsPerSegment);
        const start = wordGroup[0].start / 1000;
        const end = wordGroup[wordGroup.length - 1].end / 1000;
        const text = wordGroup.map((w) => w.text).join(" ");

        segments.push({
          text,
          start,
          end,
        });
      }
    } else if (transcript.text) {
      logger.warn("No word-level timestamps available, using fallback");
      segments.push({
        text: transcript.text,
        start: 0,
        end: transcript.audio_duration ? transcript.audio_duration / 1000 : 0,
      });
    }

    logger.info("Transcript segments generated", {
      segmentCount: segments.length,
    });

    return segments;
  } catch (error) {
    logger.error("Transcription error", error, { videoPath });
    throw new ExternalAPIError(
      "AssemblyAI",
      error instanceof Error ? error.message : "Unknown error",
      error
    );
  }
}
