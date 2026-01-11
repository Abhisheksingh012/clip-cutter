import ffmpeg from "fluent-ffmpeg";
import path from "path";
import fs from "fs/promises";
import { DetectedMoment, TranscriptSegment } from "@/types";
import { generateSRTFile } from "./subtitle-generator";

const UPLOADS_DIR = path.join(process.cwd(), "uploads");
const CLIPS_DIR = path.join(UPLOADS_DIR, "clips");

async function ensureClipsDir() {
  try {
    await fs.access(CLIPS_DIR);
  } catch {
    await fs.mkdir(CLIPS_DIR, { recursive: true });
  }
}

export async function extractClip(
  videoPath: string,
  startTime: number,
  endTime: number,
  clipId: string,
  transcriptSegments?: TranscriptSegment[]
): Promise<{ horizontalPath: string; verticalPath: string }> {
  await ensureClipsDir();

  if (startTime < 0) {
    throw new Error(`Invalid startTime: ${startTime}. Must be >= 0`);
  }
  if (endTime <= startTime) {
    throw new Error(
      `Invalid endTime: ${endTime}. Must be > startTime (${startTime})`
    );
  }

  let videoDuration: number | null = null;
  let actualEndTime = endTime;

  try {
    const videoStats = await fs.stat(videoPath);
    if (videoStats.size < 1000) {
      throw new Error(
        `Source video file appears corrupted (size: ${videoStats.size} bytes): ${videoPath}`
      );
    }
    console.log(
      `Source video file exists: ${videoPath} (${videoStats.size} bytes)`
    );

    try {
      videoDuration = await getVideoDuration(videoPath);
      console.log(`Video duration: ${videoDuration} seconds`);

      if (startTime >= videoDuration) {
        throw new Error(
          `startTime (${startTime}s) exceeds video duration (${videoDuration}s). Skipping this clip.`
        );
      }
      if (endTime > videoDuration) {
        console.warn(
          `endTime (${endTime}s) exceeds video duration (${videoDuration}s), clamping to ${videoDuration}s`
        );
        actualEndTime = videoDuration;
      }

      if (actualEndTime <= startTime) {
        throw new Error(
          `After clamping, clip duration is invalid (startTime: ${startTime}s, endTime: ${actualEndTime}s, videoDuration: ${videoDuration}s). Skipping this clip.`
        );
      }
    } catch (durationError) {
      throw durationError;
    }
  } catch (error) {
    throw new Error(
      `Source video file not found or inaccessible: ${videoPath}. Error: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }

  const duration = actualEndTime - startTime;
  if (duration <= 0) {
    throw new Error(`Invalid duration: ${duration}. Duration must be > 0`);
  }

  const verticalPath = path.join(CLIPS_DIR, `${clipId}_vertical.mp4`);
  const tempVerticalPath = path.join(CLIPS_DIR, `${clipId}_temp_vertical.mp4`);

  console.log(
    `Extracting vertical clip: ${startTime}s to ${actualEndTime}s (duration: ${duration}s)`
  );
  console.log(`Temp output: ${tempVerticalPath}`);

  // Step 1: Extract vertical clip (9:16) directly from source video
  // Use input seeking for faster and more accurate seeking
  await new Promise<void>((resolve, reject) => {
    ffmpeg(videoPath)
      .setStartTime(startTime)
      .setDuration(duration)
      .videoFilters("crop=ih*9/16:ih:(iw-ih*9/16)/2:0")
      .videoCodec("libx264")
      .audioCodec("aac")
      .outputOptions([
        `-preset`,
        `fast`,
        `-crf`,
        `23`,
        `-avoid_negative_ts`,
        `make_zero`,
        `-fflags`,
        `+genpts`,
        `-movflags`,
        `+faststart`,
      ])
      .output(tempVerticalPath)
      .on("start", (commandLine) => {
        console.log("FFmpeg command for temp vertical clip:", commandLine);
      })
      .on("progress", (progress) => {
        console.log(
          `Extraction progress: ${Math.round(progress.percent || 0)}%`
        );
      })
      .on("end", async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));

        try {
          const stats = await fs.stat(tempVerticalPath);
          console.log(
            `Temp file created: ${tempVerticalPath} (${stats.size} bytes)`
          );

          if (stats.size < 1000) {
            const fileContent = await fs
              .readFile(tempVerticalPath, "utf8")
              .catch(() => "binary");
            const preview =
              typeof fileContent === "string"
                ? fileContent.substring(0, 200)
                : "binary data";

            reject(
              new Error(
                `Temp vertical clip file is too small (${stats.size} bytes). ` +
                  `Video extraction may have failed. File preview: ${preview}`
              )
            );
            return;
          }
          resolve();
        } catch (error) {
          reject(
            new Error(
              `Failed to verify temp vertical clip: ${
                error instanceof Error ? error.message : "Unknown error"
              }`
            )
          );
        }
      })
      .on("error", (err, stdout, stderr) => {
        console.error("Error extracting temp vertical clip:");
        console.error("Error:", err.message);
        console.error("Stdout:", stdout);
        console.error("Stderr:", stderr);

        fs.unlink(tempVerticalPath).catch(() => {});

        reject(
          new Error(
            `Failed to extract clip: ${err.message}. Stderr: ${
              stderr || "No stderr output"
            }`
          )
        );
      })
      .run();
  });

  if (transcriptSegments && transcriptSegments.length > 0) {
    const srtPath = path.join(CLIPS_DIR, `${clipId}_subtitles.srt`);
    await generateSRTFile(
      transcriptSegments,
      startTime,
      actualEndTime,
      srtPath
    );

    const tempStats = await fs.stat(tempVerticalPath);
    if (tempStats.size < 1000) {
      throw new Error(
        `Temp vertical clip file is too small (${tempStats.size} bytes). Video extraction may have failed.`
      );
    }

    // Escape the SRT path for ffmpeg (handle spaces and special characters)
    const escapedSrtPath = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:");

    // Burn subtitles into vertical clip
    await new Promise<void>((resolve, reject) => {
      ffmpeg(tempVerticalPath)
        .videoFilters(
          `subtitles='${escapedSrtPath}':force_style='FontName=Arial,FontSize=12,Bold=1,PrimaryColour=&Hffffff,OutlineColour=&H000000,Outline=1,Shadow=0,Alignment=2,MarginL=20,MarginR=20,MarginV=60,Spacing=0'`
        )
        .outputOptions(["-c:v libx264", "-c:a aac", "-preset fast", "-crf 23"])
        .output(verticalPath)
        .on("end", async () => {
          const outputStats = await fs.stat(verticalPath);
          if (outputStats.size < 1000) {
            reject(
              new Error(
                `Output vertical clip file is too small (${outputStats.size} bytes). Subtitle burn may have failed.`
              )
            );
            return;
          }
          fs.unlink(tempVerticalPath).catch(() => {});
          fs.unlink(srtPath).catch(() => {});
          resolve();
        })
        .on("error", async (err, stdout, stderr) => {
          console.warn(
            "Failed to burn captions, using clip without captions:",
            err.message
          );
          console.warn("Stderr:", stderr);
          try {
            const tempStats = await fs.stat(tempVerticalPath);
            if (tempStats.size < 1000) {
              reject(
                new Error(
                  `Temp file is corrupted (${tempStats.size} bytes). Cannot fallback.`
                )
              );
              return;
            }
            await fs.rename(tempVerticalPath, verticalPath);
            resolve();
          } catch (fallbackError) {
            reject(
              new Error(
                `Failed to burn captions and fallback failed: ${
                  fallbackError instanceof Error
                    ? fallbackError.message
                    : "Unknown error"
                }`
              )
            );
          }
        })
        .run();
    });
  } else {
    const tempStats = await fs.stat(tempVerticalPath);
    if (tempStats.size < 1000) {
      throw new Error(
        `Temp vertical clip file is too small (${tempStats.size} bytes). Video extraction may have failed.`
      );
    }
    await fs.rename(tempVerticalPath, verticalPath);
  }

  return {
    horizontalPath: `/api/uploads/clips/${path.basename(verticalPath)}`,
    verticalPath: `/api/uploads/clips/${path.basename(verticalPath)}`,
  };
}

export async function getVideoDuration(videoPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoPath, (err, metadata) => {
      if (err) {
        reject(err);
        return;
      }
      const duration = metadata.format?.duration;
      if (duration == null) {
        reject(new Error("Could not determine video duration"));
        return;
      }
      resolve(duration);
    });
  });
}

export async function processMoments(
  videoPath: string,
  moments: DetectedMoment[],
  transcriptSegments?: TranscriptSegment[]
): Promise<
  Array<{
    moment: DetectedMoment;
    horizontalPath: string;
    verticalPath: string;
  }>
> {
  const results = [];

  let videoDuration: number | null = null;
  try {
    videoDuration = await getVideoDuration(videoPath);
    console.log(
      `Video duration: ${videoDuration}s. Processing ${moments.length} moments.`
    );
  } catch (error) {
    console.warn(
      `Could not get video duration: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }

  for (let i = 0; i < moments.length; i++) {
    const moment = moments[i];

    if (videoDuration !== null) {
      if (moment.startTime >= videoDuration) {
        console.warn(
          `Skipping moment ${i + 1}: startTime (${
            moment.startTime
          }s) exceeds video duration (${videoDuration}s)`
        );
        continue;
      }
      if (moment.endTime > videoDuration) {
        console.warn(
          `Moment ${i + 1}: endTime (${
            moment.endTime
          }s) exceeds video duration (${videoDuration}s), will be clamped`
        );
      }
    }

    const clipId = `clip_${Date.now()}_${i}`;

    try {
      const paths = await extractClip(
        videoPath,
        moment.startTime,
        moment.endTime,
        clipId,
        transcriptSegments
      );

      results.push({
        moment,
        ...paths,
      });
    } catch (error) {
      console.error(
        `Failed to extract clip for moment ${i + 1} (${moment.startTime}s - ${
          moment.endTime
        }s):`,
        error instanceof Error ? error.message : "Unknown error"
      );
      continue;
    }
  }

  console.log(
    `Successfully processed ${results.length} out of ${moments.length} moments`
  );
  return results;
}
