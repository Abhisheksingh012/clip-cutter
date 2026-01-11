import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { generateTranscript } from "@/lib/transcript";
import { detectMoments } from "@/lib/ai-moments";
import { processMoments } from "@/lib/video-processor";
import { TranscriptSegment, DetectedMoment } from "@/types";
import path from "path";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const maxDuration = 600; // 10 minutes for processing

// Helper function to send SSE event
function sendEvent(
  controller: ReadableStreamDefaultController,
  data: {
    stage?: string;
    progress?: number;
    message?: string;
    error?: string;
    details?: string;
    clips?: unknown[];
  }
) {
  const message = `data: ${JSON.stringify(data)}\n\n`;
  controller.enqueue(new TextEncoder().encode(message));
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await params;

  // Create a readable stream for SSE
  const stream = new ReadableStream({
    async start(controller) {
      try {
        // Send initial connection event
        sendEvent(controller, { stage: "connected", progress: 0 });

        // Get video with transcript and clips in a single query
        const video = await prisma.video.findUnique({
          where: { id: videoId },
          include: {
            transcript: true,
            clips: true,
          },
        });

        if (!video) {
          sendEvent(controller, {
            stage: "error",
            progress: 0,
            error: "Video not found",
          });
          controller.close();
          return;
        }

        if (video.status === "processing") {
          sendEvent(controller, {
            stage: "error",
            progress: 0,
            error: "Video is already being processed",
          });
          controller.close();
          return;
        }

        // Update status to processing
        await prisma.video.update({
          where: { id: videoId },
          data: { status: "processing" },
        });

        sendEvent(controller, {
          stage: "uploaded",
          progress: 0,
          message: "Video uploaded successfully",
        });

        try {
          // Get full path to video file
          const relativePath = video.originalPath.replace("/api/uploads/", "");
          const videoPath = path.join(process.cwd(), "uploads", relativePath);

          // Resume logic: Use data existence to determine resume points
          let segments: TranscriptSegment[] | null = null;
          let moments: DetectedMoment[] | null = null;

          // Step 1: Check if transcript exists, load or generate (already fetched with video)
          if (video.transcript && video.transcript.segments) {
            // Transcript exists, load it
            segments = video.transcript
              .segments as unknown as TranscriptSegment[];
            sendEvent(controller, {
              stage: "transcribing",
              progress: 25,
              message: `Loaded transcript with ${segments.length} segments`,
            });
          } else {
            // Transcript doesn't exist, generate it
            sendEvent(controller, {
              stage: "transcribing",
              progress: 25,
              message: "Generating transcript...",
            });
            segments = await generateTranscript(videoPath);

            // Save transcript to database
            await prisma.transcript.upsert({
              where: { videoId },
              create: {
                videoId,
                segments: segments as unknown as Prisma.InputJsonValue,
              },
              update: {
                segments: segments as unknown as Prisma.InputJsonValue,
              },
            });

            sendEvent(controller, {
              stage: "transcribing",
              progress: 25,
              message: `Transcript generated with ${segments.length} segments`,
            });
          }

          // Step 2: Check if moments exist, load or detect
          if (video.moments) {
            // Moments exist, load them
            moments = video.moments as unknown as DetectedMoment[];
            sendEvent(controller, {
              stage: "analyzing",
              progress: 50,
              message: `Loaded ${moments.length} cached moments`,
            });
          } else {
            // Moments don't exist, detect them
            sendEvent(controller, {
              stage: "analyzing",
              progress: 50,
              message: "Analyzing transcript for key moments...",
            });

            if (!segments) {
              throw new Error("Segments not available for moment detection");
            }

            moments = await detectMoments(segments);

            // Save moments to database
            await prisma.video.update({
              where: { id: videoId },
              data: {
                moments: moments as unknown as Prisma.InputJsonValue,
              },
            });

            sendEvent(controller, {
              stage: "analyzing",
              progress: 50,
              message: `Found ${moments.length} key moments`,
            });
          }

          if (!moments || moments.length === 0) {
            await prisma.video.update({
              where: { id: videoId },
              data: { status: "completed" },
            });
            sendEvent(controller, {
              stage: "completed",
              progress: 100,
              message: "Processing completed but no moments detected",
              clips: [],
            });
            controller.close();
            return;
          }

          // Step 3: Check if clips already exist, skip if they do (already fetched with video)
          if (video.clips && video.clips.length > 0) {
            // Clips already exist, skip clipping
            sendEvent(controller, {
              stage: "completed",
              progress: 100,
              message: `Found ${video.clips.length} existing clips`,
              clips: video.clips,
            });
            await prisma.video.update({
              where: { id: videoId },
              data: { status: "completed" },
            });
            controller.close();
            return;
          }

          // Step 4: Process moments and create clips with captions

          sendEvent(controller, {
            stage: "clipping",
            progress: 75,
            message: "Extracting video clips with captions...",
          });

          if (!segments) {
            throw new Error("Segments not available for clip processing");
          }

          const processedClips = await processMoments(
            videoPath,
            moments,
            segments
          );

          // Step 4: Save clips to database (titles already optimized from detectMoments)
          sendEvent(controller, {
            stage: "clipping",
            progress: 85,
            message: `Saving ${processedClips.length} clips...`,
          });
          const clipData = processedClips.map((clip) => ({
            videoId,
            title: clip.moment.title,
            startTime: clip.moment.startTime,
            endTime: clip.moment.endTime,
            horizontalPath: clip.horizontalPath,
            verticalPath: clip.verticalPath,
          }));
          // Use createMany for bulk insert (more efficient than individual creates)
          await prisma.clip.createMany({
            data: clipData,
          });

          // Update video status to completed
          await prisma.video.update({
            where: { id: videoId },
            data: { status: "completed" },
          });

          sendEvent(controller, {
            stage: "completed",
            progress: 100,
            message: "Processing completed successfully",
            clips: clipData,
          });
          controller.close();
        } catch (error) {
          // Update status to failed
          await prisma.video.update({
            where: { id: videoId },
            data: { status: "failed" },
          });

          console.error("Processing error:", error);
          sendEvent(controller, {
            stage: "error",
            progress: 0,
            error: "Failed to process video",
            details: error instanceof Error ? error.message : "Unknown error",
          });
          controller.close();
        }
      } catch (error) {
        console.error("Stream error:", error);
        sendEvent(controller, {
          stage: "error",
          progress: 0,
          error: "Internal server error",
          details: error instanceof Error ? error.message : "Unknown error",
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
