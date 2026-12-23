export type EventKey = "sprint50" | "shuttle" | "turn" | "juggling" | "throwIn" | "dribble" | "game";
export type Cone = "far" | "middle" | "near";
export type ThrowResult = Cone | "miss" | "foul";
export type Player = { id: string; name: string; number: string };
export type Measurement = {
  playerId: string; event: EventKey; coachUid: string; updatedAt: number;
  value?: number; attempt1?: number; attempt2?: number; technical?: number;
  throws?: { declared: Cone; result: ThrowResult }[];
};
export type CoachRating = {
  playerId: string;
  coachUid: string;
  game?: "A" | "B" | "C" | "";
  comment?: string;
  coachEmail?: string; // ← ここに追加
  coachName?: string;  // ← ここに追加
  updatedAt?: number;
};
//export type CoachRating = { playerId: string; coachUid: string; game?: "A" | "B" | "C" | ""; comment: string; updatedAt: number };