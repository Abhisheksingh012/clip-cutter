import { NextRequest, NextResponse } from "next/server";
import { writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";
import { getVideoDuration } from "@/lib/video-processor";
import {
  validateVideoFile,
  ValidationError,
  AppError,
} from "@/lib/error-handler";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const maxDuration = 300; // 5 minutes for processing

const UPLOADS_DIR = path.join(process.cwd(), "uploads", "originals");

export async function POST(request: NextRequest) {
  try {
    logger.info("Video upload request received");

    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      logger.warn("Upload request missing file");
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // Validate file using centralized validation
    try {
      validateVideoFile(file);
    } catch (error) {
      if (error instanceof ValidationError) {
        logger.warn("File validation failed", {
          error:
            error instanceof Error
              ? { name: error.name, message: error.message }
              : error,
          filename: file.name,
          size: file.size,
        });
        return NextResponse.json(
          { error: error.message },
          { status: error.statusCode }
        );
      }
      throw error;
    }

    logger.debug("File validation passed", {
      filename: file.name,
      size: file.size,
      type: file.type,
    });

    // Generate unique filename
    const timestamp = Date.now();
    const originalFilename = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const filename = `${timestamp}_${originalFilename}`;
    const filePath = path.join(UPLOADS_DIR, filename);

    // Ensure uploads directory exists
    const fs = await import("fs/promises");
    try {
      await fs.access(UPLOADS_DIR);
    } catch {
      await fs.mkdir(UPLOADS_DIR, { recursive: true });
    }

    // Save file
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(filePath, buffer);

    // Get video duration
    let duration: number | null = null;
    try {
      logger.debug("Extracting video duration");
      duration = await getVideoDuration(filePath);
      logger.debug("Video duration extracted", { duration });
    } catch (error) {
      logger.warn("Failed to get video duration", {
        error:
          error instanceof Error
            ? { name: error.name, message: error.message }
            : error,
        filePath,
      });
      // Continue without duration - not critical for upload
    }

    // Save to database
    logger.debug("Saving video metadata to database");
    const video = await prisma.video.create({
      data: {
        filename: originalFilename,
        originalPath: `/api/uploads/originals/${filename}`,
        duration,
        status: "uploaded",
      },
    });

    logger.info("Video uploaded successfully", {
      videoId: video.id,
      filename: video.filename,
    });

    return NextResponse.json({
      id: video.id,
      filename: video.filename,
      duration: video.duration,
      status: video.status,
    });
  } catch (error) {
    logger.error("Video upload failed", error);

    if (error instanceof ValidationError || error instanceof AppError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      {
        error: "Failed to upload video",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
