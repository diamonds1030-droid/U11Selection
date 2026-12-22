import type { EventKey, Measurement, Player } from "./types";

export const eventNames: Record<EventKey, string> = {
  sprint50: "50m走", shuttle: "20mシャトルラン", turn: "ターン",
  juggling: "リフティング", throwIn: "スローイン", dribble: "コーンドリブル", game: "試合評価"
};
export const rankEvents: EventKey[] = ["sprint50", "shuttle", "turn", "dribble"];

export function rankFor(players: Player[], records: Measurement[], event: EventKey, playerId: string): number | null {
  const current = records.find(r => r.playerId === playerId && r.event === event);
  const v = current?.value;
  if (v === undefined || v === null || !Number.isFinite(v)) return null;
  const vals = players.map(p => records.find(r => r.playerId === p.id && r.event === event)?.value)
    .filter((x): x is number => x !== undefined && x !== null && Number.isFinite(x));
  const better = vals.filter(x => event === "shuttle" ? x > v : x < v).length;
  return better + 1;
}
export function rankPoints(rank: number | null): number {
  if (rank === null) return 0;
  if (rank <= 5) return 5;
  if (rank <= 10) return 4;
  if (rank <= 15) return 3;
  if (rank <= 20) return 2;
  return 1;
}
export function jugglingPoints(best: number): number {
  if (best >= 100) return 5;
  if (best >= 80) return 4;
  if (best >= 60) return 3;
  if (best >= 40) return 2;
  if (best >= 20) return 1;
  return 0;
}
export function throwInPoints(r: Measurement | undefined): number {
  return (r?.throws ?? []).reduce((sum, t) => {
    if (t.declared !== t.result) return sum;
    return sum + (t.declared === "far" ? 2 : t.declared === "middle" ? 1 : 0.5);
  }, 0);
}
export function eventScore(players: Player[], records: Measurement[], p: Player, event: EventKey): number {
  const r = records.find(x => x.playerId === p.id && x.event === event);
  if (!r) return 0;
  if (event === "juggling") return jugglingPoints(Math.max(r.attempt1 ?? 0, r.attempt2 ?? 0));
  if (event === "throwIn") return throwInPoints(r);
  const rank = rankFor(players, records, event, p.id);
  const base = rankPoints(rank);
  return event === "dribble" ? base + (r.technical ?? 0) : base;
}
export function numericTotal(players: Player[], records: Measurement[], p: Player): number {
  return (["sprint50","shuttle","turn","juggling","throwIn","dribble"] as EventKey[])
    .reduce((s, e) => s + eventScore(players, records, p, e), 0);
}
export function gamePoints(game?: string): number {
  return game === "A" ? 5 : game === "B" ? 3 : game === "C" ? 1 : 0;
}