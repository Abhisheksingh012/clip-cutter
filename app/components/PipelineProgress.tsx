"use client";

export type PipelineStage =
  | "uploaded"
  | "transcribing"
  | "analyzing"
  | "clipping"
  | "completed"
  | "error"
  | "connected";

interface PipelineProgressProps {
  stage: PipelineStage;
  progress: number;
  message?: string;
  error?: string;
}

interface StageInfo {
  name: string;
  label: string;
  progress: number;
}

const stages: Record<PipelineStage, StageInfo> = {
  connected: { name: "connected", label: "Connecting...", progress: 0 },
  uploaded: { name: "uploaded", label: "Video Uploaded", progress: 0 },
  transcribing: {
    name: "transcribing",
    label: "Generating Transcript",
    progress: 25,
  },
  analyzing: { name: "analyzing", label: "Analyzing Content", progress: 50 },
  clipping: { name: "clipping", label: "Creating Clips", progress: 75 },
  completed: { name: "completed", label: "Completed", progress: 100 },
  error: { name: "error", label: "Error", progress: 0 },
};

export default function PipelineProgress({
  stage,
  progress,
  message,
  error,
}: PipelineProgressProps) {
  const stageOrder: PipelineStage[] = [
    "uploaded",
    "transcribing",
    "analyzing",
    "clipping",
    "completed",
  ];

  const index = stageOrder.indexOf(stage);
  const currentStageIndex = index >= 0 ? index : 0;

  const getStageStatus = (stageName: PipelineStage, index: number) => {
    if (stage === "error") {
      return "error";
    }
    if (index < currentStageIndex) {
      return "completed";
    }
    if (index === currentStageIndex && stage === stageName) {
      return "active";
    }
    return "pending";
  };

  return (
    <div className="w-full space-y-4">
      {/* Progress Bar */}
      <div className="relative">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {stages[stage]?.label || "Processing..."}
          </span>
          <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">
            {Math.round(progress)}%
          </span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
          <div
            className="bg-gradient-to-r from-blue-500 to-indigo-600 h-3 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Stage Indicators */}
      <div className="flex items-center justify-between">
        {stageOrder.map((stageName, index) => {
          const status = getStageStatus(stageName, index);
          const isLast = index === stageOrder.length - 1;

          return (
            <div key={stageName} className="flex items-center flex-1">
              <div className="flex flex-col items-center flex-1">
                {/* Stage Circle */}
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                    status === "completed"
                      ? "bg-green-500 border-green-500 text-white"
                      : status === "active"
                      ? "bg-blue-500 border-blue-500 text-white animate-pulse"
                      : status === "error"
                      ? "bg-red-500 border-red-500 text-white"
                      : "bg-gray-200 border-gray-300 text-gray-400 dark:bg-gray-700 dark:border-gray-600"
                  }`}
                >
                  {status === "completed" ? (
                    <svg
                      className="w-6 h-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  ) : status === "error" ? (
                    <svg
                      className="w-6 h-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  ) : (
                    <span className="text-sm font-semibold">{index + 1}</span>
                  )}
                </div>
                {/* Stage Label */}
                <span
                  className={`mt-2 text-xs font-medium text-center ${
                    status === "active"
                      ? "text-blue-600 dark:text-blue-400"
                      : status === "completed"
                      ? "text-green-600 dark:text-green-400"
                      : "text-gray-500 dark:text-gray-400"
                  }`}
                >
                  {stages[stageName]?.label}
                </span>
              </div>
              {/* Connector Line */}
              {!isLast && (
                <div
                  className={`h-0.5 flex-1 mx-2 transition-all duration-300 ${
                    index < currentStageIndex
                      ? "bg-green-500"
                      : index === currentStageIndex && stage === stageName
                      ? "bg-blue-500"
                      : "bg-gray-200 dark:bg-gray-700"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Status Message */}
      {message && (
        <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <p className="text-sm text-blue-800 dark:text-blue-200">{message}</p>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
          <p className="text-sm font-semibold text-red-800 dark:text-red-200">
            Error
          </p>
          <p className="text-sm text-red-700 dark:text-red-300 mt-1">{error}</p>
        </div>
      )}
    </div>
  );
}
