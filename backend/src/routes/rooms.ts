import { Router } from "express";
import {
  createRoomHandler,
  verifyRoomHandler,
} from "../controllers/roomController";

const router = Router();

router.post("/create", createRoomHandler);
router.get("/:code/verify", verifyRoomHandler);

export default router;
