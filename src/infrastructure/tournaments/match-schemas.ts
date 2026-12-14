import { z } from "zod";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";

/** El número de partido que va en la URL, desde 1. */
export const matchNumberSchema = z
  .string()
  .regex(/^[1-9]\d{0,3}$/)
  .transform(Number);

export const matchTargetSchema = z.object({ slug: slugSchema, number: matchNumberSchema });
