import { TranscriptSegment } from "@/types";
import fs from "fs/promises";
import path from "path";

export async function generateSRTFile(
  segments: TranscriptSegment[],
  clipStartTime: number,
  clipEndTime: number,
  outputPath: string
): Promise<string> {
  const clipSegments = segments.filter(
    (seg) => seg.start >= clipStartTime && seg.end <= clipEndTime
  );

  if (clipSegments.length === 0) {
    const emptySRT = `1\n00:00:00,000 --> 00:00:01,000\n\n`;
    await fs.writeFile(outputPath, emptySRT, "utf-8");
    return outputPath;
  }

  let srtContent = "";
  let subtitleIndex = 1;

  for (const segment of clipSegments) {
    const startRelative = segment.start - clipStartTime;
    const endRelative = segment.end - clipStartTime;

    const startTime = formatSRTTime(startRelative);
    const endTime = formatSRTTime(endRelative);

    const text = segment.text.trim();
    const maxLineLength = 40;
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      if ((currentLine + word).length <= maxLineLength) {
        currentLine += (currentLine ? ' ' : '') + word;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);

    srtContent += `${subtitleIndex}\n`;
    srtContent += `${startTime} --> ${endTime}\n`;
    srtContent += `${lines.join('\\N')}\n\n`;

    subtitleIndex++;
  }

  const dir = path.dirname(outputPath);
  await fs.mkdir(dir, { recursive: true });

  await fs.writeFile(outputPath, srtContent, "utf-8");

  return outputPath;
}

function formatSRTTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);

  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")},${milliseconds.toString().padStart(3, "0")}`;
}

