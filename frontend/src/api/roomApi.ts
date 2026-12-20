export interface CreatedRoom {
  room_code: string;
  host_name: string;
  host_token: string;
  created_at: string;
}

export interface VerifiedRoom {
  room_code: string;
  host_name: string;
  is_active: boolean;
  created_at: string;
}

export interface VerifyRoomResponse {
  valid: boolean;
  room: VerifiedRoom;
}

export async function createRoom(hostName = "Host TV"): Promise<CreatedRoom> {
  const response = await fetch("/api/v1/rooms/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ host_name: hostName }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Failed to create room");
  }

  return data as CreatedRoom;
}

export async function verifyRoom(code: string): Promise<VerifyRoomResponse> {
  const cleaned = code.trim().toUpperCase();
  const response = await fetch(
    `/api/v1/rooms/${encodeURIComponent(cleaned)}/verify`
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Room not found or inactive");
  }

  return data as VerifyRoomResponse;
}
