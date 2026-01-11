export interface TranscriptSegment {
  text: string
  start: number
  end: number
}

export interface DetectedMoment {
  startTime: number
  endTime: number
  title: string
  description: string
}

export interface VideoUpload {
  filename: string
  originalPath: string
  duration?: number
}

