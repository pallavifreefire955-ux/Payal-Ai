import { NextRequest, NextResponse } from "next/server";
import { getUserConfig } from "@/lib/config-store";
import {
  getYouTubeChannelStats,
  getYouTubeLatestComments,
} from "@/lib/tools/youtube";

export async function GET(req: NextRequest) {
  const config = await getUserConfig();
  const channel =
    req.nextUrl.searchParams.get("channel")?.trim() ||
    config.youtubeChannel ||
    process.env.YOUTUBE_CHANNEL_ID ||
    "";

  const [stats, comments] = await Promise.all([
    getYouTubeChannelStats(channel, 5),
    getYouTubeLatestComments(channel, 6),
  ]);

  return NextResponse.json({ stats, comments });
}
