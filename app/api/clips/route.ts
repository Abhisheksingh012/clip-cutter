import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const videoId = searchParams.get('videoId')

    const clips = await prisma.clip.findMany({
      where: videoId ? { videoId } : {},
      include: {
        video: {
          select: {
            id: true,
            filename: true,
            uploadedAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return NextResponse.json(clips)
  } catch (error) {
    console.error('Error fetching clips:', error)
    return NextResponse.json(
      { error: 'Failed to fetch clips', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

