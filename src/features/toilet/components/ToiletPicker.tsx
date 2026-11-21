import { toiletLabel, type Toilet } from "@/features/map/campus";

/** 건물 안 화장실(층 × 성별) 고르기 */
export function ToiletPicker({
  toilets,
  selectedId,
  onSelect,
}: {
  toilets: Toilet[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {toilets.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onSelect(t.id)}
          className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
            t.id === selectedId
              ? "border-brand-600 bg-brand-600 text-white"
              : "hover:border-brand-300 border-gray-200 bg-white text-gray-600"
          }`}
        >
          {toiletLabel(t)}
        </button>
      ))}
    </div>
  );
}
