"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

interface Clip {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  horizontalPath: string;
  verticalPath: string;
  createdAt: string;
}

interface Video {
  id: string;
  filename: string;
  originalPath: string;
  duration: number | null;
  uploadedAt: string;
  status: string;
}

export default function VideoDetailPage() {
  const params = useParams();
  const videoId = params.videoId as string;
  const [video, setVideo] = useState<Video | null>(null);
  const [clips, setClips] = useState<Clip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentClipIndex, setCurrentClipIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  const fetchVideoData = useCallback(async () => {
    try {
      const response = await fetch("/api/videos");
      if (!response.ok) throw new Error("Failed to fetch videos");
      const videos = await response.json();
      const foundVideo = videos.find((v: Video) => v.id === videoId);
      if (foundVideo) {
        setVideo(foundVideo);
      } else {
        setError("Video not found");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load video");
    }
  }, [videoId]);

  const fetchClips = useCallback(async () => {
    try {
      const response = await fetch(`/api/clips?videoId=${videoId}`);
      if (!response.ok) throw new Error("Failed to fetch clips");
      const data = await response.json();
      setClips(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load clips");
    } finally {
      setLoading(false);
    }
  }, [videoId]);

  useEffect(() => {
    if (videoId) {
      fetchVideoData();
      fetchClips();
    }
  }, [videoId, fetchVideoData, fetchClips]);

  useEffect(() => {
    // Check if there's a clip ID in the URL query params
    const searchParams = new URLSearchParams(window.location.search);
    const clipId = searchParams.get("clip");
    if (clipId && clips.length > 0) {
      const index = clips.findIndex((c) => c.id === clipId);
      if (index !== -1) {
        setCurrentClipIndex(index);
      }
    }
  }, [clips]);

  const handleNextClip = useCallback(() => {
    setCurrentClipIndex((prev) => {
      if (prev < clips.length - 1) {
        return prev + 1;
      }
      return prev;
    });
    setIsPlaying(true);
  }, [clips.length]);

  const handlePrevClip = useCallback(() => {
    setCurrentClipIndex((prev) => {
      if (prev > 0) {
        return prev - 1;
      }
      return prev;
    });
    setIsPlaying(true);
  }, []);

  const handlePlayPause = useCallback(() => {
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play();
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  }, []);

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        handleNextClip();
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        handlePrevClip();
      } else if (e.key === " ") {
        e.preventDefault();
        handlePlayPause();
      }
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, [handleNextClip, handlePrevClip, handlePlayPause]);

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  if (error || !video) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-white text-xl">{error || "Video not found"}</div>
        <Link href="/dashboard" className="ml-4 text-blue-500 hover:underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  if (clips.length === 0) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-white text-xl">No clips found for this video</div>
        <Link href="/dashboard" className="ml-4 text-blue-500 hover:underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const currentClip = clips[currentClipIndex];

  return (
    <div className="min-h-screen bg-black">
      {/* Header */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-black/80 backdrop-blur-sm border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link
            href="/dashboard"
            className="text-white hover:text-gray-300 flex items-center gap-2"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to Dashboard
          </Link>
          <div className="text-white">
            <div className="text-sm text-gray-400">{video.filename}</div>
            <div className="text-xs text-gray-500">
              Clip {currentClipIndex + 1} of {clips.length}
            </div>
          </div>
        </div>
      </div>

      {/* Reels-style Viewer */}
      <div className="flex items-center justify-center min-h-screen pt-16 pb-20 px-4">
        <div className="relative w-full max-w-sm mx-auto flex flex-col items-center justify-center">
          {/* Video Container */}
          <div className="relative w-full aspect-[9/16] bg-black rounded-lg overflow-hidden shadow-2xl flex items-center justify-center">
            <video
              key={currentClip.id}
              ref={videoRef}
              src={currentClip.verticalPath}
              loop
              playsInline
              autoPlay
              className="w-full h-full object-contain mx-auto"
              style={{ display: "block" }}
              onEnded={handleNextClip}
              onClick={handlePlayPause}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
            />

            {/* Play/Pause Overlay */}
            {!isPlaying && (
              <div
                className="absolute inset-0 flex items-center justify-center bg-black/30 cursor-pointer"
                onClick={handlePlayPause}
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlayPause();
                  }}
                  className="bg-white/90 hover:bg-white text-black rounded-full p-4 transition-colors"
                  aria-label="Play"
                >
                  <svg
                    className="w-12 h-12"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </button>
              </div>
            )}

            {/* Clip Title Overlay - Reels Style */}
            <div className="absolute bottom-4 left-0 right-0 px-4 z-10">
              <h2 className="text-white text-xl font-bold drop-shadow-2xl text-center">
                {currentClip.title}
              </h2>
            </div>

            {/* Navigation Arrows */}
            {currentClipIndex > 0 && (
              <button
                onClick={handlePrevClip}
                className="absolute left-4 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full transition-colors"
                aria-label="Previous clip"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
              </button>
            )}

            {currentClipIndex < clips.length - 1 && (
              <button
                onClick={handleNextClip}
                className="absolute right-4 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full transition-colors"
                aria-label="Next clip"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>
            )}
          </div>

          {/* Clip Thumbnails */}
          <div className="mt-4 flex gap-2 overflow-x-auto pb-2 px-2">
            {clips.map((clip, index) => (
              <button
                key={clip.id}
                onClick={() => setCurrentClipIndex(index)}
                className={`flex-shrink-0 w-20 h-32 rounded-lg overflow-hidden border-2 transition-all ${
                  index === currentClipIndex
                    ? "border-white scale-105"
                    : "border-gray-700 opacity-60 hover:opacity-80"
                }`}
              >
                <video
                  src={clip.verticalPath}
                  className="w-full h-full object-cover"
                  muted
                  preload="metadata"
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
