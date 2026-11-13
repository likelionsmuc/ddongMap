import { campusBounds, projectToBox, type CampusBuilding } from "../campus";
import type { LatLng } from "../geo";
import { BuildingPin, HereDot } from "./BuildingPin";

/**
 * 카카오맵 키가 없거나 SDK 를 못 불러왔을 때의 약도.
 * 건물 위치를 상대 좌표로 찍는다 (북쪽이 위). 내 위치는 캠퍼스 안일 때만 표시.
 */
export function SchematicMap({
  campus,
  here,
  onSelect,
}: {
  campus: CampusBuilding[];
  here: LatLng | null;
  onSelect: (building: CampusBuilding) => void;
}) {
  const bounds = campusBounds(campus);
  const hereInside =
    here !== null &&
    bounds !== null &&
    here.latitude >= bounds.swLat &&
    here.latitude <= bounds.neLat &&
    here.longitude >= bounds.swLng &&
    here.longitude <= bounds.neLng;
  const HERE_ID = -1;
  const positions = projectToBox([...campus, ...(hereInside ? [{ ...here, id: HERE_ID }] : [])]);
  const herePosition = positions.get(HERE_ID);

  return (
    <>
      <div className="absolute inset-0 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] opacity-20" />

      {herePosition && (
        <div className="absolute -translate-x-1/2 -translate-y-1/2" style={herePosition}>
          <HereDot />
        </div>
      )}

      {campus.map((b) => (
        <BuildingPin
          key={b.id}
          building={b}
          onSelect={onSelect}
          className="absolute -translate-x-1/2 -translate-y-1/2 transform"
          style={positions.get(b.id)}
        />
      ))}
    </>
  );
}
