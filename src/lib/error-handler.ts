/**
 * Error handling utilities for consistent error management
 */

export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, "VALIDATION_ERROR", details);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super(
      id ? `${resource} with id ${id} not found` : `${resource} not found`,
      404,
      "NOT_FOUND"
    );
  }
}

export class ExternalAPIError extends AppError {
  constructor(
    service: string,
    message: string,
    public originalError?: unknown
  ) {
    super(
      `${service} API error: ${message}`,
      502,
      "EXTERNAL_API_ERROR",
      originalError
    );
  }
}

/**
 * Retry utility with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number;
    initialDelay?: number;
    maxDelay?: number;
    backoffMultiplier?: number;
    retryableErrors?: (error: unknown) => boolean;
  } = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 10000,
    backoffMultiplier = 2,
    retryableErrors = (error) => {
      // Default: retry on network errors or rate limits
      if (error instanceof Error) {
        return (
          error.message.includes("ECONNRESET") ||
          error.message.includes("ETIMEDOUT") ||
          error.message.includes("429") ||
          error.message.includes("rate limit")
        );
      }
      return false;
    },
  } = options;

  let lastError: unknown;
  let delay = initialDelay;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      // Don't retry if it's the last attempt or error is not retryable
      if (attempt === maxRetries || !retryableErrors(error)) {
        throw error;
      }

      // Wait before retrying with exponential backoff
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * backoffMultiplier, maxDelay);
    }
  }

  throw lastError;
}

/**
 * Safe JSON parse with error handling
 */
export function safeJsonParse<T>(
  json: string,
  fallback?: T
): T | undefined {
  try {
    return JSON.parse(json) as T;
  } catch (error) {
    if (fallback !== undefined) {
      return fallback;
    }
    throw new ValidationError(`Invalid JSON: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

/**
 * Validate video file
 */
export function validateVideoFile(file: File): void {
  const maxSize = 500 * 1024 * 1024; // 500MB
  const allowedTypes = ["video/mp4", "video/quicktime", "video/x-msvideo"]; // MP4, MOV, AVI

  if (file.size > maxSize) {
    throw new ValidationError(
      `File size exceeds maximum allowed size of ${maxSize / 1024 / 1024}MB`
    );
  }

  if (!allowedTypes.includes(file.type)) {
    throw new ValidationError(
      `File type ${file.type} not supported. Allowed types: ${allowedTypes.join(", ")}`
    );
  }
}

/**
 * Validate clip timestamps
 */
export function validateClipTimestamps(
  startTime: number,
  endTime: number,
  videoDuration?: number
): void {
  if (startTime < 0) {
    throw new ValidationError(`startTime must be >= 0, got ${startTime}`);
  }

  if (endTime <= startTime) {
    throw new ValidationError(
      `endTime (${endTime}) must be > startTime (${startTime})`
    );
  }

  if (videoDuration !== undefined && videoDuration !== null) {
    if (startTime >= videoDuration) {
      throw new ValidationError(
        `startTime (${startTime}) exceeds video duration (${videoDuration})`
      );
    }

    if (endTime > videoDuration) {
      // This is a warning, not an error - we'll clamp it
      console.warn(
        `endTime (${endTime}) exceeds video duration (${videoDuration}), will be clamped`
      );
    }
  }
}

