import { commandHandler } from "@/lib/research/handlers";

/** Changes to public research. For the owner only: see the handler. */
export const POST = commandHandler("public");
