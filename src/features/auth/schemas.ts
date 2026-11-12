import { z } from "zod";

import { USER_GENDERS } from "@/db/schema";

export const setGenderSchema = z.object({ gender: z.enum(USER_GENDERS) });
export type SetGenderInput = z.input<typeof setGenderSchema>;
