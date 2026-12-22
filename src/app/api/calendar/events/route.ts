import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserConfig } from "@/lib/config-store";
import { createCalendarEvent, listCalendarEvents } from "@/lib/tools/calendar";

const createSchema = z.object({
  summary: z.string().trim().min(1).max(200),
  start: z.string().trim().min(1),
  end: z.string().trim().optional(),
  description: z.string().max(1000).optional(),
  location: z.string().max(300).optional(),
});

export async function GET(req: NextRequest) {
  const config = await getUserConfig();
  const calendarId =
    req.nextUrl.searchParams.get("calendarId")?.trim() ||
    config.calendarId ||
    process.env.GOOGLE_CALENDAR_ID ||
    "primary";
  const result = await listCalendarEvents({ calendarId, maxResults: 10 });
  return NextResponse.json({ result });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid meeting details.", details: parsed.error.issues },
      { status: 400 }
    );
  }
  const config = await getUserConfig();
  const result = await createCalendarEvent({
    ...parsed.data,
    calendarId: config.calendarId,
    timezone: config.timezone,
  });
  return NextResponse.json({ result });
}
