import type { ToolResultPayload } from "../types";

const YT_API_BASE = "https://www.googleapis.com/youtube/v3";

interface YouTubeErrorJson {
  error?: { message?: string; errors?: Array<{ reason?: string }> };
}

async function ytFetch<T>(endpoint: string, params: Record<string, string>): Promise<T> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("YOUTUBE_API_KEY is not configured in environment variables.");
  }
  const url = new URL(`${YT_API_BASE}/${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  url.searchParams.set("key", apiKey);

  const res = await fetch(url.toString(), { cache: "no-store" });
  if (!res.ok) {
    let msg = `YouTube API returned HTTP ${res.status}`;
    try {
      const err = (await res.json()) as YouTubeErrorJson;
      if (err.error?.message) msg = err.error.message;
    } catch {
      // ignore parse failure
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

interface ChannelItem {
  id: string;
  snippet: {
    title: string;
    customUrl?: string;
    thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
  };
  statistics: {
    subscriberCount?: string;
    hiddenSubscriberCount?: boolean;
    viewCount?: string;
    videoCount?: string;
  };
  contentDetails?: {
    relatedPlaylists?: { uploads?: string };
  };
}

async function resolveChannel(channelInput: string): Promise<ChannelItem> {
  const raw = channelInput.trim();
  if (!raw) {
    throw new Error(
      "No YouTube channel is configured yet. Set YOUTUBE_CHANNEL_ID in .env.local or enter your @handle in Paayal Settings."
    );
  }

  // Direct Channel ID (UC...)
  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(raw)) {
    const data = await ytFetch<{ items?: ChannelItem[] }>("channels", {
      part: "snippet,statistics,contentDetails",
      id: raw,
    });
    if (data.items?.[0]) return data.items[0];
  }

  // @handle lookup
  const cleanHandle = raw.startsWith("@") ? raw : raw.includes("youtube.com/@") ? `@${raw.split("youtube.com/@")[1].split(/[/?#]/)[0]}` : `@${raw}`;
  const byHandle = await ytFetch<{ items?: ChannelItem[] }>("channels", {
    part: "snippet,statistics,contentDetails",
    forHandle: cleanHandle.replace(/^@/, ""),
  });
  if (byHandle.items?.[0]) return byHandle.items[0];

  // Legacy username fallback
  const byUser = await ytFetch<{ items?: ChannelItem[] }>("channels", {
    part: "snippet,statistics,contentDetails",
    forUsername: raw.replace(/^@/, ""),
  });
  if (byUser.items?.[0]) return byUser.items[0];

  // Search fallback
  const search = await ytFetch<{ items?: Array<{ id?: { channelId?: string } }> }>("search", {
    part: "id",
    q: raw,
    type: "channel",
    maxResults: "1",
  });
  const foundId = search.items?.[0]?.id?.channelId;
  if (foundId) {
    const resolved = await ytFetch<{ items?: ChannelItem[] }>("channels", {
      part: "snippet,statistics,contentDetails",
      id: foundId,
    });
    if (resolved.items?.[0]) return resolved.items[0];
  }

  throw new Error(`Could not find YouTube channel matching "${raw}". Try using your UC... Channel ID or @handle.`);
}

export async function getYouTubeChannelStats(
  channelInput: string,
  maxVideos = 5
): Promise<ToolResultPayload> {
  try {
    const channel = await resolveChannel(channelInput);
    const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
    const recentVideos: Array<{
      id: string;
      title: string;
      publishedAt: string;
      views: number;
      likes: number;
      comments: number;
      thumbnailUrl?: string;
      url: string;
    }> = [];

    if (uploadsPlaylistId) {
      const playlist = await ytFetch<{
        items?: Array<{ contentDetails?: { videoId?: string } }>;
      }>("playlistItems", {
        part: "contentDetails",
        playlistId: uploadsPlaylistId,
        maxResults: String(Math.min(Math.max(maxVideos, 1), 10)),
      });
      const ids = (playlist.items || [])
        .map((i) => i.contentDetails?.videoId)
        .filter((id): id is string => Boolean(id));

      if (ids.length > 0) {
        const videosRes = await ytFetch<{
          items?: Array<{
            id: string;
            snippet: {
              title: string;
              publishedAt: string;
              thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
            };
            statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
          }>;
        }>("videos", {
          part: "snippet,statistics",
          id: ids.join(","),
        });

        for (const v of videosRes.items || []) {
          recentVideos.push({
            id: v.id,
            title: v.snippet.title,
            publishedAt: v.snippet.publishedAt,
            views: Number(v.statistics?.viewCount || 0),
            likes: Number(v.statistics?.likeCount || 0),
            comments: Number(v.statistics?.commentCount || 0),
            thumbnailUrl: v.snippet.thumbnails?.medium?.url || v.snippet.thumbnails?.default?.url,
            url: `https://www.youtube.com/watch?v=${v.id}`,
          });
        }
      }
    }

    return {
      kind: "youtube_stats",
      channelTitle: channel.snippet.title,
      channelId: channel.id,
      customUrl: channel.snippet.customUrl,
      thumbnailUrl:
        channel.snippet.thumbnails?.medium?.url || channel.snippet.thumbnails?.default?.url,
      subscribers: Number(channel.statistics.subscriberCount || 0),
      hiddenSubscribers: Boolean(channel.statistics.hiddenSubscriberCount),
      totalViews: Number(channel.statistics.viewCount || 0),
      videoCount: Number(channel.statistics.videoCount || 0),
      recentVideos,
    };
  } catch (err) {
    return {
      kind: "error",
      toolName: "get_youtube_channel_stats",
      error: err instanceof Error ? err.message : "Failed to fetch YouTube channel stats.",
      hint: "Open Settings (sliders icon) to enter your YouTube @handle or UC... Channel ID, and make sure YOUTUBE_API_KEY has YouTube Data API v3 enabled.",
    };
  }
}

export async function getYouTubeLatestComments(
  channelInput: string,
  maxResults = 10
): Promise<ToolResultPayload> {
  try {
    const channel = await resolveChannel(channelInput);
    const data = await ytFetch<{
      items?: Array<{
        id: string;
        snippet: {
          videoId?: string;
          topLevelComment?: {
            snippet?: {
              authorDisplayName?: string;
              textOriginal?: string;
              textDisplay?: string;
              likeCount?: number;
              publishedAt?: string;
            };
          };
        };
      }>;
    }>("commentThreads", {
      part: "snippet",
      allThreadsRelatedToChannelId: channel.id,
      order: "time",
      maxResults: String(Math.min(Math.max(maxResults, 1), 25)),
    });

    const videoIds = Array.from(
      new Set((data.items || []).map((i) => i.snippet.videoId).filter((v): v is string => Boolean(v)))
    );
    const titleMap = new Map<string, string>();
    if (videoIds.length > 0) {
      try {
        const videos = await ytFetch<{
          items?: Array<{ id: string; snippet: { title: string } }>;
        }>("videos", { part: "snippet", id: videoIds.slice(0, 20).join(",") });
        for (const v of videos.items || []) titleMap.set(v.id, v.snippet.title);
      } catch {
        // non-fatal
      }
    }

    const comments = (data.items || []).map((item) => {
      const s = item.snippet.topLevelComment?.snippet;
      const vid = item.snippet.videoId;
      return {
        id: item.id,
        author: s?.authorDisplayName || "Viewer",
        text: (s?.textOriginal || s?.textDisplay || "").slice(0, 320),
        likeCount: s?.likeCount || 0,
        publishedAt: s?.publishedAt || "",
        videoId: vid,
        videoTitle: vid ? titleMap.get(vid) : undefined,
        url: vid ? `https://www.youtube.com/watch?v=${vid}&lc=${item.id}` : undefined,
      };
    });

    return {
      kind: "youtube_comments",
      channelTitle: channel.snippet.title,
      comments,
    };
  } catch (err) {
    return {
      kind: "error",
      toolName: "get_youtube_latest_comments",
      error: err instanceof Error ? err.message : "Failed to fetch YouTube comments.",
      hint: "Ensure comments are enabled on your channel videos and YOUTUBE_CHANNEL_ID is configured.",
    };
  }
}

export async function gatherYouTubeUploadIdeasContext(
  channelInput: string,
  niche?: string
): Promise<ToolResultPayload> {
  const stats = await getYouTubeChannelStats(channelInput, 8);
  const commentsRes = await getYouTubeLatestComments(channelInput, 15);

  if (stats.kind === "error") {
    return {
      kind: "youtube_ideas",
      channelTitle: niche || "Your Channel",
      topThemes: niche ? [niche] : [],
      audienceSignals: [],
      recentTitles: [],
      note:
        "No live YouTube channel configured yet, so upload ideas will be tailored to the user's stated niche and long-term memory. Add your channel handle in Settings to ground ideas in real views & comments.",
    };
  }

  if (stats.kind !== "youtube_stats") return stats;

  const recentTitles = stats.recentVideos.map((v) => `${v.title} (${v.views} views)`);
  const topVideos = [...stats.recentVideos].sort((a, b) => b.views - a.views).slice(0, 3);
  const audienceSignals =
    commentsRes.kind === "youtube_comments"
      ? commentsRes.comments.slice(0, 10).map((c) => `${c.author}: "${c.text.slice(0, 140)}"`)
      : [];

  return {
    kind: "youtube_ideas",
    channelTitle: stats.channelTitle,
    topThemes: topVideos.map((v) => v.title),
    audienceSignals,
    recentTitles,
    note: `Grounded in ${stats.recentVideos.length} recent uploads and ${audienceSignals.length} latest audience comments${niche ? ` with focus on "${niche}"` : ""}.`,
  };
}
