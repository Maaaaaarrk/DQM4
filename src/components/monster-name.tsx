import { monsterNumber } from "@/lib/monster-label";
import { MONSTERS } from "@/lib/monsters";
import { cn } from "@/lib/utils";

/** A monster's name with its number as a small trailing superscript. */
export function MonsterName({
  id,
  name,
  className,
}: {
  id: string | null | undefined;
  /** Text to show in place of the stored name. */
  name?: string;
  className?: string;
}) {
  const number = monsterNumber(id);
  const shown = name ?? (id ? MONSTERS[id]?.name : undefined) ?? id ?? "";
  return (
    <>
      {shown}
      {number == null ? null : (
        <sup className={cn("relative -top-[0.5em] ml-0.5 align-baseline text-[0.6em] font-bold leading-none tabular-nums opacity-70", className)}>
          {`#${number}`}
        </sup>
      )}
    </>
  );
}
