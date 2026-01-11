# Video Atomization Tool

A Next.js application that automatically transforms long-form videos into short, shareable clips using AI-powered moment detection and automated video processing.

## Overview

This tool takes a long-form video (10-30 minutes), generates a timestamped transcript, uses AI to identify 3-5 key moments, and automatically creates clips in both horizontal (16:9) and vertical (9:16) formats.

## Features

- 🎥 **Video Upload**: Drag-and-drop interface for uploading videos (up to 500MB)
- 📝 **Automatic Transcript Generation**: Uses AssemblyAI to generate timestamped transcripts (free tier available)
- 🤖 **AI-Powered Moment Detection**: Google Gemini analyzes transcripts to identify engaging moments
- 🎯 **Enhanced Title Generation**: AI-generated engaging, social media-optimized titles for each clip
- 🎬 **Burned-in Captions**: Automatically adds captions/subtitles directly into video clips
- ✂️ **Automated Clipping**: ffmpeg extracts clips at detected timestamps
- 📱 **Multi-Format Export**: Generates both horizontal (16:9) and vertical (9:16) versions
- 💾 **Metadata Storage**: PostgreSQL database stores all clip metadata
- 🎨 **Enhanced Dashboard**: Search, filter, sort, and view statistics for all clips
- ⚡ **Real-time Pipeline**: Live progress updates using Server-Sent Events (SSE) showing each processing stage

## Demo

### Video Clip Generation

Watch how the application automatically processes a video, generates transcripts, detects key moments, and creates shareable clips with burned-in captions:

[![Video Clip Generation Demo](https://img.shields.io/badge/Watch%20Demo-Loom-blue)](https://www.loom.com/share/b8525de55b4c4a83aebe13577ce0da2e)

### Smart Resume Capability

The application intelligently resumes processing from the last completed stage. If a transcript already exists or viral segments have been detected, it skips those steps and continues from where it left off, saving time and API costs:

[![Smart Resume Demo](https://img.shields.io/badge/Watch%20Demo-Loom-blue)](https://www.loom.com/share/28f52f4360a145c38693939be2a26e2b)

**Key Benefits:**

- ✅ Avoids redundant API calls by reusing existing transcripts
- ✅ Resumes from any stage (transcript, moments, or clips)
- ✅ Saves processing time and reduces costs
- ✅ Enables recovery from partial failures

## Tech Stack

- **Framework**: Next.js 14 (App Router) with TypeScript
- **Database**: PostgreSQL with Prisma ORM
- **Video Processing**: ffmpeg via fluent-ffmpeg
- **AI Services**:
  - AssemblyAI for transcript generation (free tier: 5 hours/month)
  - Google Gemini (gemini-1.5-flash) for moment detection and title generation (free tier: 60 req/min, 1,500 req/day)
- **Styling**: Tailwind CSS

## Prerequisites

- Node.js 18+ and npm
- PostgreSQL database (local or cloud - [Neon](https://neon.tech) recommended)
- ffmpeg installed on your system
- AssemblyAI API key (for transcription - [free tier available](https://www.assemblyai.com/))
- Google Gemini API key (for moment detection - [free tier available](https://makersuite.google.com/app/apikey))

## Installation

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd poseidon
```

### 2. Install dependencies

```bash
npm install
```

### 3. Install ffmpeg

**macOS:**

```bash
brew install ffmpeg
```

**Ubuntu/Debian:**

```bash
sudo apt-get update
sudo apt-get install ffmpeg
```

**Windows:**
Download from [ffmpeg.org](https://ffmpeg.org/download.html) and add to PATH

### 4. Set up environment variables

Create a `.env` file in the root directory:

```env
# Database (use your PostgreSQL connection string)
DATABASE_URL="postgresql://user:password@localhost:5432/poseidon?schema=public"

# AssemblyAI API Key (for transcription - get from https://www.assemblyai.com/)
ASSEMBLYAI_API_KEY="your-assemblyai-api-key-here"

# Google Gemini API Key (for moment detection - get from https://makersuite.google.com/app/apikey)
GOOGLE_GEMINI_API_KEY="your-google-gemini-api-key-here"

# Next.js (optional, defaults to localhost:3000)
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 5. Set up the database

```bash
# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma migrate dev --name init
```

### 6. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## System Architecture

### High-Level Architecture

The application follows a simple 4-stage pipeline:

```mermaid
graph LR
    A[📤 Upload Video] --> B[📝 Generate Transcript]
    B --> C[🤖 Detect Moments]
    C --> D[✂️ Create Clips]
    D --> E[✅ Complete]

    style A fill:#e1f5ff
    style B fill:#fff4e1
    style C fill:#ffe1f5
    style D fill:#e1ffe1
    style E fill:#e1f5ff
```

**System Components:**

```
┌─────────────┐
│   Browser   │
└──────┬──────┘
       │
       ▼
┌─────────────────┐     ┌──────────────┐     ┌─────────────┐
│  Next.js API    │────▶│  PostgreSQL  │     │  FileSystem │
│   (Backend)     │     │  (Database)  │     │  (Storage)  │
└────────┬────────┘     └──────────────┘     └─────────────┘
         │
         ├──────────────┐
         │              │
         ▼              ▼
┌──────────────┐  ┌──────────────┐
│ AssemblyAI   │  │ Google Gemini│
│ (Transcript) │  │ (AI Analysis)│
└──────────────┘  └──────────────┘
```

### Pipeline Flow

```
Video Upload → Transcript Generation → AI Moment Detection → Video Clipping → Multi-Format Export → Database Storage
```

### Detailed Component Breakdown

#### 1. **Upload Endpoint** (`/api/upload/route.ts`)

- Accepts video file uploads via multipart/form-data
- Validates file type (MP4, MOV, AVI) and size (max 500MB)
- Extracts video metadata (duration) using ffprobe
- Saves original video to `/uploads/originals/`
- Creates Video record in database with status "uploaded"
- Returns video ID and metadata

#### 2. **Processing Pipeline** (`/api/process/[videoId]/route.ts` & `/api/process/[videoId]/stream/route.ts`)

**Standard Endpoint** (`/api/process/[videoId]`):

- Synchronous processing endpoint
- Returns final result after completion
- Suitable for server-side processing

**Streaming Endpoint** (`/api/process/[videoId]/stream`):

- Uses Server-Sent Events (SSE) for real-time updates
- Emits progress events at each stage
- Better UX for long-running operations

**Processing Stages**:

1.  **Transcript Generation** (25% progress)

    - Extracts audio from video using ffmpeg
    - Uploads audio to AssemblyAI
    - Receives word-level timestamped transcript
    - Groups words into segments (12 words per segment)
    - Caches transcript in database for resume capability

2.  **Moment Detection** (50% progress)

    - Sends transcript to Google Gemini with structured prompt
    - AI identifies 3-5 key moments (30s-3min each)
    - Generates social-media-optimized titles (5-8 words)
    - Validates moments against video duration
    - Caches moments in database for resume capability

3.  **Clip Extraction** (75-90% progress)

    - For each detected moment:
      - Extracts vertical clip (9:16) directly from source
      - Generates SRT subtitle file from transcript segments
      - Burns captions into video using ffmpeg subtitles filter
      - Validates clip timestamps against video bounds
      - Handles errors gracefully (continues with other clips)
    - Saves clips to `/uploads/clips/`

4.  **Database Storage** (95-100% progress)
    - Creates Clip records with metadata
    - Updates Video status to "completed"
    - Returns all generated clips

#### 3. **Resume Logic**

- Infers processing stage from data existence:
  - No transcript → Start from transcript generation
  - Transcript exists but no moments → Start from moment detection
  - Moments exist but no clips → Start from clip extraction
- Prevents redundant API calls and processing
- Enables recovery from partial failures

#### 4. **Clip Management** (`/api/clips/route.ts`)

- `GET /api/clips` - Retrieves all clips (optionally filtered by videoId)
- Supports filtering and sorting

### Database Schema

```mermaid
erDiagram
    Video ||--o| Transcript : has
    Video ||--o{ Clip : generates
    Video {
        string id PK
        string filename
        string originalPath
        float duration
        datetime uploadedAt
        string status
        json moments
    }
    Transcript {
        string id PK
        string videoId FK
        json segments
        datetime createdAt
    }
    Clip {
        string id PK
        string videoId FK
        string title
        float startTime
        float endTime
        string horizontalPath
        string verticalPath
        datetime createdAt
    }
```

**Video Table**

- `id`: Unique identifier (CUID)
- `filename`: Original filename
- `originalPath`: Path to uploaded video file
- `duration`: Video duration in seconds (nullable)
- `uploadedAt`: Timestamp of upload
- `status`: Processing status enum (uploaded, processing, completed, failed)
- `moments`: Cached JSON array of detected moments (for resume capability)
- Relationships: One-to-one with Transcript, One-to-many with Clips

**Transcript Table**

- `id`: Unique identifier (CUID)
- `videoId`: Foreign key to Video (unique, cascade delete)
- `segments`: JSON array of transcript segments with timestamps
- `createdAt`: Timestamp of transcript generation
- Relationship: Many-to-one with Video

**Clip Table**

- `id`: Unique identifier (CUID)
- `videoId`: Foreign key to Video (cascade delete)
- `title`: AI-generated social-media-optimized title
- `startTime`: Clip start time in seconds
- `endTime`: Clip end time in seconds
- `horizontalPath`: Path to horizontal (16:9) clip (currently uses vertical path)
- `verticalPath`: Path to vertical (9:16) clip
- `createdAt`: Timestamp of clip generation
- Relationship: Many-to-one with Video

**Schema Design Decisions**:

- Used JSON fields for `moments` and `segments` to store flexible data structures
- Cascade deletes ensure data consistency (deleting video removes transcripts and clips)
- Unique constraint on `Transcript.videoId` ensures one transcript per video
- Status field enables tracking processing state and resume logic

## API Usage

### Upload Video

```bash
POST /api/upload
Content-Type: multipart/form-data

FormData:
  file: <video file>
```

Response:

```json
{
  "id": "clx...",
  "filename": "video.mp4",
  "duration": 1200.5,
  "status": "uploaded"
}
```

### Process Video

```bash
POST /api/process/[videoId]
```

Response:

```json
{
  "message": "Processing completed successfully",
  "clips": [
    {
      "id": "clx...",
      "title": "Key Moment Title",
      "startTime": 120.5,
      "endTime": 180.3,
      "horizontalPath": "/uploads/clips/clip_horizontal.mp4",
      "verticalPath": "/uploads/clips/clip_vertical.mp4"
    }
  ]
}
```

### Get All Clips

```bash
GET /api/clips
GET /api/clips?videoId=<videoId>
```

Response:

```json
[
  {
    "id": "clx...",
    "title": "Clip Title",
    "startTime": 120.5,
    "endTime": 180.3,
    "horizontalPath": "/api/uploads/clips/clip_horizontal.mp4",
    "verticalPath": "/api/uploads/clips/clip_vertical.mp4",
    "video": {
      "id": "clx...",
      "filename": "video.mp4"
    }
  }
]
```

## AI Integration

### Why These AI APIs?

**AssemblyAI** was chosen for transcription because:

- ✅ **Free tier available** (5 hours/month) - perfect for MVP development
- ✅ **Word-level timestamps** - enables precise clip boundaries
- ✅ **Production-grade reliability** - well-documented API with good error handling
- ✅ **Simple integration** - straightforward upload → transcribe workflow
- ❌ **Cost at scale** - ~$0.90/hour for paid tier (acceptable for MVP)

**Google Gemini** was chosen for moment detection because:

- ✅ **Free tier available** (60 req/min, 1,500 req/day) - sufficient for development
- ✅ **Reliable JSON output** - structured responses reduce parsing errors
- ✅ **Single API for both tasks** - moment detection and title generation in one call (saves tokens)
- ✅ **Good content analysis** - effectively identifies engaging moments from transcripts
- ✅ **Cost-effective** - `gemini-2.5-flash-lite` model balances speed and cost
- ❌ **Rate limits** - may require queuing at scale (acceptable for MVP)

**Alternative Considered**: OpenAI GPT-4 + Whisper

- ❌ More expensive (no free tier)
- ❌ Requires separate APIs for transcription and analysis
- ✅ Better JSON structure adherence (but not worth the cost for MVP)

---

### AssemblyAI - Transcript Generation

**Purpose**: Generate timestamped transcripts from video audio with word-level precision.

**Implementation Details** (`src/lib/transcript.ts`):

1. **Audio Extraction**:

   ```typescript
   // Extracts audio from video using ffmpeg
   ffmpeg(videoPath).output(audioPath).audioCodec("libmp3lame");
   ```

2. **API Call**:

   ```typescript
   const audioFile = await fs.readFile(audioPath);
   const uploadUrl = await client.files.upload(audioFile);
   const transcript = await client.transcripts.transcribe({
     audio: uploadUrl,
   });
   ```

3. **Response Processing**:
   - Receives word-level timestamps (start/end in milliseconds)
   - Groups words into segments (12 words per segment)
   - Converts timestamps to seconds
   - Returns `TranscriptSegment[]` array

**Request Example**:

```json
{
  "audio": "https://cdn.assemblyai.com/upload/...",
  "word_timestamps": true
}
```

**Response Structure**:

```json
{
  "words": [
    {
      "text": "Hello",
      "start": 0,
      "end": 500
    }
  ],
  "audio_duration": 120000
}
```

**Error Handling**:

- Validates `ASSEMBLYAI_API_KEY` environment variable
- Cleans up temporary audio files
- Provides detailed error messages
- Falls back to single segment if word timestamps unavailable

**Cost Considerations**:

- Free tier: 5 hours/month
- Paid: $0.00025 per second (~$0.90 per hour)
- Audio extraction adds ~10-20% overhead

**Rate Limits**: None specified for free tier (reasonable use)

**Get API Key**: [AssemblyAI Platform](https://www.assemblyai.com/)

---

### Google Gemini - Moment Detection & Title Generation

**Purpose**: Analyze transcripts to identify engaging moments and generate social-media-optimized titles.

**Implementation Details** (`src/lib/ai-moments.ts`):

1. **Model Configuration**:

   ```typescript
   const genAI = new GoogleGenerativeAI(apiKey, {
     apiVersion: "v1", // Explicitly use v1 API
   });

   const model = genAI.getGenerativeModel({
     model: "models/gemini-2.5-flash-lite",
     systemInstruction: "Expert at analyzing video content...",
     generationConfig: {
       temperature: 0.8, // Creative titles
     },
   });
   ```

2. **Prompt Engineering**:

   - Formats transcript with timestamps: `[MM:SS - MM:SS] text`
   - Explicit JSON structure requirements
   - Constraints: 3-5 moments, 30s-3min duration, 5-8 word titles
   - Social media optimization guidelines

3. **Request Example**:

   ```typescript
   const prompt = `Analyze the following video transcript...
   Return ONLY the JSON array, no other text.`;

   const result = await model.generateContent(prompt);
   const content = result.response.text();
   ```

4. **Response Processing**:

   ````typescript
   // Remove markdown code blocks if present
   const jsonContent = content
     .replace(/```json\n?/g, "")
     .replace(/```\n?/g, "")
     .trim();
   const moments: DetectedMoment[] = JSON.parse(jsonContent);

   // Validate structure
   return moments.filter(
     (m) => m.startTime != null && m.endTime != null && m.title
   );
   ````

**Expected Response Structure**:

```json
[
  {
    "startTime": 120.5,
    "endTime": 180.3,
    "title": "The Power of Silence",
    "description": "Speaker discusses how silence can be powerful"
  }
]
```

**Error Handling**:

- Validates `GOOGLE_GEMINI_API_KEY` environment variable
- Handles JSON parsing errors with detailed logging
- Filters invalid responses (missing fields)
- Provides fallback error messages

**Cost Considerations**:

- Free tier: 60 requests/minute, 1,500 requests/day
- Paid: Varies by model (gemini-2.5-flash-lite is cost-effective)
- Single API call handles both moment detection and title generation (saves tokens)

**Rate Limits**:

- Free tier: 60 req/min, 1,500 req/day
- May require queuing or exponential backoff at scale

**Model Selection Rationale**:

- `gemini-2.5-flash-lite`: Fast, free-tier friendly, good JSON output
- Previously tried: `gemini-pro`, `gemini-1.5-flash`, `gemini-2.0-flash` (quota/availability issues)

**Get API Key**: [Google AI Studio](https://makersuite.google.com/app/apikey)

**Best Practices**:

- Cache moments in database to avoid redundant API calls
- Implement retry logic with exponential backoff for rate limits
- Monitor token usage for cost optimization
- Validate JSON structure before parsing

## Real-time Pipeline Updates

The application uses **Server-Sent Events (SSE)** to provide real-time progress updates during video processing. The frontend connects to `/api/process/[videoId]/stream` and receives updates for each stage:

1. **uploaded** (0%) - Video uploaded successfully
2. **transcribing** (25%) - Generating transcript with AssemblyAI
3. **analyzing** (50%) - Google Gemini analyzing transcript for moments
4. **clipping** (75-90%) - ffmpeg extracting clips with burned-in captions
5. **enhancing** (85-95%) - AI generating engaging titles for clips
6. **completed** (100%) - All clips generated and ready

The `PipelineProgress` component displays these stages visually with progress indicators and status messages.

## Video Processing

### ffmpeg Commands

**Clip Extraction:**

```bash
ffmpeg -i input.mp4 -ss START_TIME -t DURATION -c:v libx264 -c:a aac -preset fast -crf 23 output.mp4
```

**Vertical Conversion (9:16):**

```bash
ffmpeg -i clip.mp4 -vf "crop=ih*9/16:ih:(iw-ih*9/16)/2:0" -c:v libx264 -c:a aac vertical.mp4
```

**Caption Burn-in:**

```bash
ffmpeg -i clip.mp4 -vf "subtitles=subtitles.srt:force_style='FontSize=24,PrimaryColour=&Hffffff,OutlineColour=&H000000,Outline=2,Alignment=2,MarginV=20'" -c:v libx264 -c:a aac output.mp4
```

The implementation uses `fluent-ffmpeg` for programmatic control. Captions are automatically generated from transcript segments and burned into both horizontal and vertical formats.

## Scaling Considerations

### Current State: Budget-Friendly Prototype

This application is designed as a **budget-friendly prototype** optimized for development and testing:

- ✅ Free-tier AI APIs (AssemblyAI & Google Gemini)
- ✅ Local file storage (no cloud storage costs)
- ✅ Single-server deployment (no infrastructure complexity)
- ✅ Synchronous processing (no queue system overhead)


**Current Limitations**:

- File storage limited to single server
- Processing blocks request threads
- No horizontal scaling capability
- Manual retry for failed operations
- some css fixes needed 

## Production Scaling Recommendations

To scale this application for production use, consider implementing the following:

#### 1. **Cloud Storage (S3/R2)**

- Migrate video storage from local filesystem to AWS S3 or Cloudflare R2
- Benefits: Unlimited storage, CDN integration, automatic backups, cost-effective at scale
- Implementation: Replace file writes with S3 SDK calls, update file paths in database

#### 2. **Direct-to-S3 Multipart Uploads**

- Upload large files directly from browser to S3 using presigned URLs
- Benefits: Bypasses server (reduces load), supports large files, faster uploads, resumable uploads
- Implementation: Generate presigned URLs in API, upload parts directly from frontend, complete multipart upload

#### 3. **Queue System for Processing**

- Implement job queue (Bull/BullMQ with Redis) for background processing
- Benefits: Non-blocking API responses, horizontal scaling, retry logic, priority queues, job monitoring
- Implementation: Add jobs to queue in API route, worker processes consume jobs, process videos asynchronously

#### 4. **Serverless Workers (Lambda/Kubernetes)**

- Use AWS Lambda or Kubernetes pods for video processing workers
- **Lambda**: Pay-per-use, automatic scaling, no server management (15-min timeout limit)
- **Kubernetes**: Full control, native ffmpeg support, auto-scaling based on queue length, better for long-running processes

#### 5. **Additional Scaling Points**

- **Database Optimization**: Connection pooling (PgBouncer), read replicas, JSONB instead of JSON
- **Caching Layer**: Redis cache for clips, CDN for video files, cache transcript results
- **Monitoring**: APM tools (Datadog, New Relic), queue monitoring, video processing metrics, cost tracking
- **Load Balancing**: ALB/Cloudflare for API servers, health checks, graceful shutdown
- **Cost Optimization**: Spot instances for workers, video compression, archive old videos to Glacier, optimize API usage
- **Security**: Signed URLs for video access, rate limiting, input validation, CORS configuration

## Future Enhancements

- [x] Auto-generate engaging titles for clips
- [x] Add burned-in captions to exported clips
- [ ] Background job processing with queue system
- [ ] Smart caching to avoid re-processing same videos
- [ ] Thumbnail generation for clips
- [ ] Video preview before processing
- [ ] Batch processing multiple videos
- [ ] Custom clip duration preferences
- [ ] Export to social media formats (TikTok, Instagram Reels, YouTube Shorts)

## Troubleshooting

### ffmpeg not found

Ensure ffmpeg is installed and available in your PATH:

```bash
ffmpeg -version
```

### Database connection errors

Verify your `DATABASE_URL` is correct and the database is accessible:

```bash
npx prisma db pull
```

### API errors

**AssemblyAI:**

- Verify your `ASSEMBLYAI_API_KEY` is correct
- Check your AssemblyAI account has sufficient credits (free tier: 5 hours/month)
- Ensure the API key has transcription permissions

**Google Gemini:**

- Verify your `GOOGLE_GEMINI_API_KEY` is correct
- Check your Google AI Studio account has sufficient quota (free tier: 60 req/min, 1,500 req/day)
- Ensure the API key has access to Gemini models

### Video processing fails

- Check video file is not corrupted
- Verify ffmpeg can read the video format
- Check available disk space in `/uploads` directory

## License

MIT

## Contributing

This is a job assignment project. Contributions are welcome but not expected.

## Contact

For questions or issues, please open an issue in the repository.
