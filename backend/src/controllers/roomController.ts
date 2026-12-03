import { Request, Response } from "express";
import { createRoom, verifyRoom } from "../services/roomService";

export async function createRoomHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const hostName =
      typeof req.body?.host_name === "string" ? req.body.host_name : undefined;
    const room = await createRoom(hostName);
    res.status(201).json(room);
  } catch (err) {
    console.error("[rooms] create failed:", (err as Error).message);
    res.status(500).json({ error: "Failed to create room" });
  }
}

export async function verifyRoomHandler(
  req: Request,
  res: Response
): Promise<void> {
  const rawCode = String(req.params.code ?? "").trim();
  if (!rawCode) {
    res.status(400).json({ error: "Room code is required" });
    return;
  }

  try {
    const room = await verifyRoom(rawCode);
    if (!room) {
      res.status(404).json({ valid: false, error: "Room not found or inactive" });
      return;
    }
    res.json({ valid: true, room });
  } catch (err) {
    console.error("[rooms] verify failed:", (err as Error).message);
    res.status(500).json({ error: "Failed to verify room" });
  }
}
