"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { inferVideoStatus } from "@/lib/video-status";

interface Clip {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  horizontalPath: string;
  verticalPath: string;
  createdAt: string;
  video: {
    id: string;
    filename: string;
    uploadedAt: string;
  };
}

interface Video {
  id: string;
  filename: string;
  originalPath: string;
  duration: number | null;
  uploadedAt: string;
  status: string;
  transcript: { segments: unknown } | null;
  moments: unknown;
  clips: { id: string }[] | null;
}

type SortOption = "newest" | "oldest" | "title" | "duration";

export default function Dashboard() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [filterVideoId, setFilterVideoId] = useState<string>("");
  const [processingVideoId, setProcessingVideoId] = useState<string | null>(
    null
  );

  useEffect(() => {
    fetchClips();
    fetchVideos();
  }, []);

  const fetchClips = async () => {
    try {
      const response = await fetch("/api/clips");
      if (!response.ok) {
        throw new Error("Failed to fetch clips");
      }
      const data = await response.json();
      setClips(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load clips");
    } finally {
      setLoading(false);
    }
  };

  const fetchVideos = async () => {
    try {
      const response = await fetch("/api/videos");
      if (!response.ok) {
        throw new Error("Failed to fetch videos");
      }
      const data = await response.json();
      setVideos(data);
    } catch (err) {
      console.error("Error fetching videos:", err);
    }
  };

  const handleRetryProcessing = async (videoId: string) => {
    setProcessingVideoId(videoId);
    try {
      // Open SSE connection to process video
      const eventSource = new EventSource(`/api/process/${videoId}/stream`);

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.stage === "completed") {
            eventSource.close();
            setProcessingVideoId(null);
            // Refresh clips and videos
            fetchClips();
            fetchVideos();
          } else if (data.error) {
            eventSource.close();
            setProcessingVideoId(null);
            setError(data.error || "Processing failed");
          }
        } catch (err) {
          console.error("Error parsing SSE data:", err);
        }
      };

      eventSource.onerror = () => {
        eventSource.close();
        setProcessingVideoId(null);
        setError("Connection error. Please try again.");
      };
    } catch (err) {
      setProcessingVideoId(null);
      setError(
        err instanceof Error ? err.message : "Failed to start processing"
      );
    }
  };

  // Get unique video sources for filter
  const videoSources = useMemo(() => {
    const sources = new Map<string, { id: string; filename: string }>();
    clips.forEach((clip) => {
      if (!sources.has(clip.video.id)) {
        sources.set(clip.video.id, {
          id: clip.video.id,
          filename: clip.video.filename,
        });
      }
    });
    return Array.from(sources.values());
  }, [clips]);

  // Filter and sort clips
  const filteredAndSortedClips = useMemo(() => {
    let filtered = clips;

    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (clip) =>
          clip.title.toLowerCase().includes(query) ||
          clip.video.filename.toLowerCase().includes(query)
      );
    }

    // Apply video source filter
    if (filterVideoId) {
      filtered = filtered.filter((clip) => clip.video.id === filterVideoId);
    }

    // Apply sorting
    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "newest":
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        case "oldest":
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case "title":
          return a.title.localeCompare(b.title);
        case "duration":
          return b.endTime - b.startTime - (a.endTime - a.startTime);
        default:
          return 0;
      }
    });

    return sorted;
  }, [clips, searchQuery, filterVideoId, sortBy]);

  // Calculate statistics
  const statistics = useMemo(() => {
    const totalClips = clips.length;
    const totalVideos = videos.length; // Count all videos, not just those with clips
    const totalDuration = clips.reduce(
      (sum, clip) => sum + (clip.endTime - clip.startTime),
      0
    );
    const avgDuration = totalClips > 0 ? totalDuration / totalClips : 0;

    return {
      totalClips,
      totalVideos,
      totalDuration,
      avgDuration,
    };
  }, [clips, videos]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatDate = (dateString: string) => {
    // Use UTC to avoid timezone-related hydration mismatches
    const date = new Date(dateString);
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const month = months[date.getUTCMonth()];
    const day = date.getUTCDate();
    const year = date.getUTCFullYear();
    const hours = date.getUTCHours();
    const minutes = date.getUTCMinutes();
    const ampm = hours >= 12 ? "PM" : "AM";
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, "0");
    return `${month} ${day}, ${year} ${displayHours}:${displayMinutes} ${ampm}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-300">Loading clips...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
            <div>
              <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
                Video Clips Dashboard
              </h1>
              <p className="text-gray-600 dark:text-gray-300">
                {statistics.totalClips}{" "}
                {statistics.totalClips === 1 ? "clip" : "clips"} from{" "}
                {statistics.totalVideos}{" "}
                {statistics.totalVideos === 1 ? "video" : "videos"}
              </p>
            </div>
            <Link
              href="/"
              className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              Upload New Video
            </Link>
          </div>

          {/* Statistics Cards */}
          {clips.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4">
                <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                  Total Clips
                </div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">
                  {statistics.totalClips}
                </div>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4">
                <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                  Total Videos
                </div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">
                  {statistics.totalVideos}
                </div>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4">
                <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                  Total Duration
                </div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">
                  {formatTime(statistics.totalDuration)}
                </div>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4">
                <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">
                  Avg Duration
                </div>
                <div className="text-2xl font-bold text-gray-900 dark:text-white">
                  {formatTime(statistics.avgDuration)}
                </div>
              </div>
            </div>
          )}

          {/* Search and Filters */}
          {clips.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 mb-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Search */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Search
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search by title or filename..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full px-4 py-2 pl-10 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <svg
                      className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                  </div>
                </div>

                {/* Filter by Video */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Filter by Video
                  </label>
                  <select
                    value={filterVideoId}
                    onChange={(e) => setFilterVideoId(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">All Videos</option>
                    {videoSources.map((video) => (
                      <option key={video.id} value={video.id}>
                        {video.filename}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sort */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Sort By
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="newest">Newest First</option>
                    <option value="oldest">Oldest First</option>
                    <option value="title">Title (A-Z)</option>
                    <option value="duration">Duration</option>
                  </select>
                </div>
              </div>

              {/* Results count */}
              {searchQuery || filterVideoId ? (
                <div className="mt-4 text-sm text-gray-600 dark:text-gray-400">
                  Showing {filteredAndSortedClips.length} of {clips.length}{" "}
                  clips
                </div>
              ) : null}
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-red-800 dark:text-red-200">{error}</p>
            </div>
          )}

          {/* Videos Pending Processing Section */}
          {videos.filter((v) => {
            const statusInfo = inferVideoStatus(v);
            return statusInfo.canResume || v.status === "failed";
          }).length > 0 && (
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                Videos Pending Processing
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {videos
                  .filter((v) => {
                    const statusInfo = inferVideoStatus(v);
                    return statusInfo.canResume || v.status === "failed";
                  })
                  .map((video) => {
                    const statusInfo = inferVideoStatus(video);
                    return (
                      <div
                        key={video.id}
                        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6"
                      >
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex-1 min-w-0 pr-2">
                            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2 line-clamp-2 break-all overflow-hidden">
                              {video.filename}
                            </h3>
                            <div className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                              <div>
                                Status:{" "}
                                <span
                                  className={`font-semibold ${
                                    statusInfo.status === "Failed"
                                      ? "text-red-600 dark:text-red-400"
                                      : statusInfo.status === "Processing"
                                      ? "text-blue-600 dark:text-blue-400"
                                      : statusInfo.status === "Completed"
                                      ? "text-green-600 dark:text-green-400"
                                      : "text-yellow-600 dark:text-yellow-400"
                                  }`}
                                >
                                  {statusInfo.status}
                                </span>
                              </div>
                              <div className="text-xs text-gray-500 dark:text-gray-500">
                                Next: {statusInfo.nextStep}
                              </div>
                              {video.duration && (
                                <div>
                                  Duration: {formatTime(video.duration)}
                                </div>
                              )}
                              <div>
                                Uploaded: {formatDate(video.uploadedAt)}
                              </div>
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => handleRetryProcessing(video.id)}
                          disabled={
                            processingVideoId === video.id ||
                            !statusInfo.canResume
                          }
                          className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {processingVideoId === video.id
                            ? "Processing..."
                            : statusInfo.status === "Failed"
                            ? "Retry Processing"
                            : statusInfo.canResume
                            ? statusInfo.nextStep
                            : statusInfo.nextStep}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Clips Section */}
          {clips.length > 0 && (
            <>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                Generated Clips
              </h2>
              {filteredAndSortedClips.length === 0 ? (
                <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-12 text-center">
                  <svg
                    className="mx-auto h-16 w-16 text-gray-400 mb-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                  <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">
                    No clips found
                  </h2>
                  <p className="text-gray-600 dark:text-gray-300 mb-6">
                    Try adjusting your search or filters
                  </p>
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setFilterVideoId("");
                    }}
                    className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Group clips by video */}
                  {Array.from(
                    new Set(filteredAndSortedClips.map((c) => c.video.id))
                  ).map((videoId) => {
                    const videoClips = filteredAndSortedClips.filter(
                      (c) => c.video.id === videoId
                    );
                    const video = videoClips[0].video;
                    const videoData = videos.find((v) => v.id === videoId);

                    return (
                      <div
                        key={videoId}
                        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg overflow-hidden"
                      >
                        <div className="p-6 border-b border-gray-200 dark:border-gray-700">
                          <div className="flex items-center justify-between flex-wrap gap-4">
                            <div>
                              <h3 className="text-xl font-semibold text-gray-900 dark:text-white">
                                {video.filename}
                              </h3>
                              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                {videoClips.length} clip
                                {videoClips.length !== 1 ? "s" : ""} •{" "}
                                {videoData?.duration
                                  ? formatTime(videoData.duration)
                                  : "Unknown duration"}
                              </p>
                            </div>
                            <Link
                              href={`/videos/${videoId}`}
                              className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors flex items-center gap-2"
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
                                  d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                                />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                                />
                              </svg>
                              View Clips
                            </Link>
                          </div>
                        </div>
                        <div className="p-6">
                          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                            {videoClips.map((clip) => (
                              <Link
                                key={clip.id}
                                href={`/videos/${videoId}?clip=${clip.id}`}
                                className="group relative aspect-[9/16] bg-gray-200 dark:bg-gray-700 rounded-lg overflow-hidden hover:scale-105 transition-transform"
                              >
                                <video
                                  src={clip.verticalPath}
                                  className="w-full h-full object-cover"
                                  muted
                                  preload="metadata"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-end">
                                  <div className="p-2 w-full">
                                    <p className="text-white text-xs font-semibold line-clamp-2 drop-shadow-lg">
                                      {clip.title}
                                    </p>
                                  </div>
                                </div>
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Show empty state only if no videos and no clips */}
          {clips.length === 0 && videos.length === 0 && !loading && (
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-12 text-center">
              <svg
                className="mx-auto h-16 w-16 text-gray-400 mb-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                />
              </svg>
              <h2 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">
                No clips yet
              </h2>
              <p className="text-gray-600 dark:text-gray-300 mb-6">
                Upload a video to start generating clips
              </p>
              <Link
                href="/"
                className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
              >
                Upload Video
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
