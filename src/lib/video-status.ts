/**
 * Helper function to infer video processing status and next step based on data existence
 */

interface VideoStatusInfo {
  status: string;
  nextStep: string;
  canResume: boolean;
}

export function inferVideoStatus(video: {
  status: string;
  transcript: { segments: unknown } | null;
  moments: unknown;
  clips?: { id: string }[] | null;
}): VideoStatusInfo {
  // If status is processing, show processing state (don't override this)
  if (video.status === "processing") {
    return {
      status: "Processing",
      nextStep: "Please wait...",
      canResume: false,
    };
  }

  // Infer status from data existence (prioritize data over status field)
  const hasTranscript = !!video.transcript;
  const hasMoments = !!video.moments;
  const clipCount = video.clips?.length || 0;
  const hasClips = clipCount > 0;

  if (!hasTranscript) {
    // No transcript - show uploaded or failed based on status
    return {
      status: video.status === "failed" ? "Failed" : "Uploaded",
      nextStep: "Generate Transcript",
      canResume: true,
    };
  }

  if (!hasMoments) {
    // Has transcript but no moments - show transcribed
    return {
      status: "Transcribed",
      nextStep: "Detect Moments",
      canResume: true,
    };
  }

  if (!hasClips) {
    // Has moments but no clips - show moments detected
    return {
      status: "Moments Detected",
      nextStep: "Generate Clips",
      canResume: true,
    };
  }

  // Has everything - show completed
  return {
    status: "Completed",
    nextStep: `View ${clipCount} ${clipCount === 1 ? "clip" : "clips"}`,
    canResume: false,
  };
}

