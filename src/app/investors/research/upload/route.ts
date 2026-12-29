import { uploadHandler } from "@/lib/research/handlers";

/** PDFs of exclusive research. For the owner only: see the handler. */
export const POST = uploadHandler("exclusive");
