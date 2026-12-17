import { redirect } from "next/navigation";
import { RoomClient } from "@/components/RoomClient";
import { isPublicRoom, normalizeRoomCode } from "@/lib/roomCode";

export default async function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const normalized = normalizeRoomCode(code);

  if (!normalized) {
    redirect("/");
  }

  return <RoomClient roomCode={normalized} isPublic={isPublicRoom(normalized)} />;
}
