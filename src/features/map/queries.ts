import "server-only";

import { asc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { buildings } from "@/db/schema";

const buildingColumns = {
  id: buildings.id,
  name: buildings.name,
  latitude: buildings.latitude,
  longitude: buildings.longitude,
  floors: buildings.floors,
};

export type BuildingSummary = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  floors: string[];
};

export async function listBuildings(): Promise<BuildingSummary[]> {
  return getDb().select(buildingColumns).from(buildings).orderBy(asc(buildings.name));
}

export async function findBuildingById(id: number): Promise<BuildingSummary | null> {
  const [row] = await getDb()
    .select(buildingColumns)
    .from(buildings)
    .where(eq(buildings.id, id))
    .limit(1);
  return row ?? null;
}
