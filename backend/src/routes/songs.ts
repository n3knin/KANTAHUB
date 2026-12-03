import { Router } from "express";
import {
  getSongByIdHandler,
  searchSongsHandler,
} from "../controllers/songController";

const router = Router();

router.get("/", searchSongsHandler);
router.get("/:id", getSongByIdHandler);

export default router;
