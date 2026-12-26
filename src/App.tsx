import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, type User } from "firebase/auth";
//import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, query, serverTimestamp, setDoc } from "firebase/firestore";
import { collection, deleteField, doc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db, firebaseConfigured } from "./firebase";
import { eventNames, eventScore, gamePoints, numericTotal, rankFor, rankPoints } from "./scoring";
import type { EventKey, Measurement, Player, Cone, ThrowResult, CoachRating } from "./types";

const initialPlayers: Player[] = Array.from({length:21}, (_,i)=>({id:`demo-${i+1}`,name:`選手${String(i+1).padStart(2,"0")}`,number:String(i+1)}));
const numericEventOrder: EventKey[] = ["sprint50", "shuttle", "turn", "juggling", "throwIn", "dribble"];
const eventOrder: EventKey[] = [...numericEventOrder, "game"];
const coneLabels: Record<Cone,string> = {far:"遠",middle:"中",near:"近"};
const resultLabels: Record<ThrowResult,string> = {...coneLabels,miss:"命中なし",foul:"ファールスロー"};

export default function App() {
  const [user,setUser] = useState<User|null>(null);
  const [email,setEmail] = useState(""); const [password,setPassword] = useState("");
  const [authMode,setAuthMode] = useState<"login"|"register">("login");
  const [players,setPlayers] = useState<Player[]>(initialPlayers);
  const [records,setRecords] = useState<Measurement[]>([]);
  const [ratings,setRatings] = useState<CoachRating[]>([]);
  const [selectedEvent,setSelectedEvent] = useState<EventKey>("sprint50");
  const [tab,setTab] = useState<"input"|"ranking"|"players">("input");
  const [notice,setNotice] = useState("");
  const [newName,setNewName] = useState("");
const ADMIN_UIDS: string[] = [
  "V7CoIYtjlKMlYRYgqC0VRe5U8D72",
  "JTF45YnL1HUZSAJdz67hUYIJxYm1"
];
const ADMIN_EMAILS: string[] = [
  "hyodo@iokickers.local",
  "ka2sangtr32@yahoo.co.jp"
];

  useEffect(()=> {
    if (!auth) return;
    return onAuthStateChanged(auth, setUser);
  },[]);
  useEffect(()=> {
    if (!db || !user) { setRecords([]); setRatings([]); return; }
    const unsubM = onSnapshot(collection(db,"measurements"), snap =>
      setRecords(snap.docs.map(d=>({...(d.data() as Measurement), id:d.id} as Measurement & {id:string}))));
    const unsubR = onSnapshot(collection(db,"coachRatings"), snap =>
      setRatings(snap.docs.map(d=>d.data() as CoachRating)));
    const unsubP = onSnapshot(collection(db,"players"), snap => {
      if (!snap.empty) setPlayers(snap.docs.map(d=>({...(d.data() as Player),id:d.id})));
    });
    return ()=>{unsubM();unsubR();unsubP();};
  },[user]);

  const myRecord = (p:Player,e:EventKey) => records.find(r=>r.playerId===p.id && r.event===e && r.coachUid===(user?.uid ?? "demo"));
  
// 測定6項目：全コーチ共有で1件取得
const sharedRecord = (p: Player, e: EventKey) =>
  records.find((r) => r.playerId === p.id && r.event === e);

// 測定6項目：全コーチ共有で保存（誰が更新したかは lastUpdatedBy 等で残すなら任意）
const updateRecord = async (p: Player, e: EventKey, patch: Partial<Measurement>) => {
  const uid = user?.uid ?? "demo";
  const existing = sharedRecord(p, e);
  const nextLocal: Measurement = {
    ...existing,
    ...patch,
    playerId: p.id,
    event: e,
    coachUid: uid, // 最終更新者として保持
    updatedAt: Date.now(),
  };

  if ("value" in patch && patch.value === undefined) delete nextLocal.value;
  if ("attempt1" in patch && patch.attempt1 === undefined) delete nextLocal.attempt1;
  if ("attempt2" in patch && patch.attempt2 === undefined) delete nextLocal.attempt2;
  if ("technical" in patch && patch.technical === undefined) delete nextLocal.technical;

  if (db && user) {
    const id = `${p.id}_${e}`; // ← uid を外して共有化
    const firestorePatch: Record<string, unknown> = {
      ...patch,
      playerId: p.id,
      event: e,
      coachUid: uid,
      updatedAt: Date.now(),
    };
    if ("value" in patch && patch.value === undefined) firestorePatch.value = deleteField();
    if ("attempt1" in patch && patch.attempt1 === undefined) firestorePatch.attempt1 = deleteField();
    if ("attempt2" in patch && patch.attempt2 === undefined) firestorePatch.attempt2 = deleteField();
    if ("technical" in patch && patch.technical === undefined) firestorePatch.technical = deleteField();

    await setDoc(doc(db, "measurements", id), firestorePatch, { merge: true });
    setRecords((old) => [
      ...old.filter((r) => !(r.playerId === p.id && r.event === e)),
      nextLocal,
    ]);
  } else {
    setRecords((old) => [
      ...old.filter((r) => !(r.playerId === p.id && r.event === e)),
      nextLocal,
    ]);
  }
};

function NumberField({
  value,
  step = "0.01",
  placeholder = "未入力",
  onCommit,
}: {
  value: number | undefined;
  step?: string;
  placeholder?: string;
  onCommit: (next: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));

  useEffect(() => {
    setText(value === undefined ? "" : String(value));
  }, [value]);

  return (
    <input
      type="number"
      inputMode={step === "1" ? "numeric" : "decimal"}
      min="0"
      step={step}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const trimmed = text.trim();
        if (trimmed === "") {
          onCommit(undefined);
          return;
        }
        const num = Number(trimmed);
        if (!Number.isNaN(num)) {
          onCommit(step === "1" ? Math.floor(num) : num);
        }
      }}
    />
  );
}

  const updateRating = async (p:Player, patch:Partial<CoachRating>) => {
    const uid = user?.uid ?? "demo";
    const existing = ratings.find(r => r.playerId === p.id && r.coachUid === uid);
    const data = {
      ...existing,
      ...patch,
      playerId: p.id,
      coachUid: uid,
      coachEmail: user?.email ?? existing?.coachEmail ?? "",
      coachName: user?.displayName ?? user?.email ?? existing?.coachName ?? "コーチ",
      comment: patch.comment ?? existing?.comment ?? "",
      updatedAt: Date.now(),
    };
    if (db && user) await setDoc(doc(db, "coachRatings", `${p.id}_${uid}`), data, { merge: true });
    else setRatings(old => [...old.filter(r => !(r.playerId === p.id && r.coachUid === uid)), data]);
  };

  const addPlayer = async () => {
    if(!newName.trim()) return;
    const p={id:crypto.randomUUID(),name:newName.trim(),number:String(players.length+1)};
    if(db && user) await setDoc(doc(db,"players",p.id),p); else setPlayers(old=>[...old,p]);
    setNewName("");
  };

  const currentUid = user?.uid ?? "demo";

const isAdmin =
  !!user &&
  (ADMIN_UIDS.includes(user.uid) ||
    ADMIN_EMAILS.includes((user.email ?? "").toLowerCase()));

  // ▼ ここに入れる（gameTotalFor / gameCountFor / sharedTotal / sorted）
  const gameTotalFor = (p: Player) =>
    ratings
      .filter((r) => r.playerId === p.id)
      .reduce((sum, r) => sum + gamePoints(r.game), 0);

  const gameCountFor = (p: Player) =>
    ratings.filter((r) => r.playerId === p.id && r.game).length;

  const sharedTotal = (p: Player) =>
    numericTotal(players, records, p) + gameTotalFor(p);

  const sorted = useMemo(
    () => [...players].sort((a, b) => sharedTotal(b) - sharedTotal(a)),
    [players, records, ratings]
  );


  if (firebaseConfigured && !user) return <main className="auth-wrap"><section className="auth-card">
    <div className="brand-mark">IO</div><h1>IO KICKERS</h1><p>セレクション採点システム</p>
    <label>メールアドレス<input value={email} onChange={e=>setEmail(e.target.value)} type="email" /></label>
    <label>パスワード<input value={password} onChange={e=>setPassword(e.target.value)} type="password" /></label>
    <button className="primary full" onClick={async()=>{try{if(!auth)return; if(authMode==="login") await signInWithEmailAndPassword(auth,email,password); else await createUserWithEmailAndPassword(auth,email,password);}catch(e){setNotice(e instanceof Error?e.message:"ログインに失敗しました");}}}>{authMode==="login"?"ログイン":"アカウント登録"}</button>
    <button className="link" onClick={()=>setAuthMode(authMode==="login"?"register":"login")}>{authMode==="login"?"初めて利用する方：アカウント登録":"ログインに戻る"}</button>
    {notice && <p className="error">{notice}</p>}
  </section></main>;

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-mark small">IO</span><div><b>IO KICKERS</b><small>SELECTION MANAGER</small></div></div>
      <div className="user-area">{user ? <><span>{user.email}</span><button className="quiet" onClick={()=>auth&&signOut(auth)}>ログアウト</button></> : <span className="demo-label">デモ入力モード</span>}</div>
    </header>
    {!firebaseConfigured && <div className="setup-warning">Firebase未設定のため、現在はこの端末内だけのデモ動作です。Firebase設定後にコーチ間でデータ共有できます。</div>}
    <main className="main">
      <section className="page-heading"><div><div className="eyebrow">PLAYER ASSESSMENT</div><h1>セレクション採点</h1><p>測定値を入力すると順位・得点を自動計算します。</p></div><div className="count-card"><b>{players.length}</b><span>選手</span></div></section>
      <nav className="tabs"><button className={tab==="input"?"active":""} onClick={()=>setTab("input")}>記録入力</button><button className={tab==="ranking"?"active":""} onClick={()=>setTab("ranking")}>総合ランキング</button><button className={tab==="players"?"active":""} onClick={()=>setTab("players")}>選手管理</button></nav>
      {tab==="input" && <>
        <section className="event-select"><h2>評価項目</h2><div className="event-grid">{eventOrder.map(e=><button key={e} className={selectedEvent===e?"event active":"event"} onClick={()=>setSelectedEvent(e)}><span>{eventNames[e]}</span><small>{e==="game"?"1人最大5点(合算)":e==="dribble"?"最大10点":e==="throwIn"?"最大6点":e==="juggling"?"最大5点":"順位評価"}</small></button>)}</div></section>
        <section className="panel"><div className="panel-head"><div><h2>{eventNames[selectedEvent]}の記録</h2><p>入力した記録はログイン中のコーチの記録として保存されます。</p></div><span className="coach-chip">{user?.email ?? "デモコーチ"}</span></div>
          <div className="player-list">{players.map(p=>{
            const r=sharedRecord(p,selectedEvent); const rank=rankFor(players,records,selectedEvent,p.id);
            return <article className="player-row" key={p.id}><div className="player-id"><span className="number">{p.number}</span><b>{p.name}</b></div>
              <div className="record-fields">
{selectedEvent === "game" ? (
  <RatingEditor
    key={`rating-${p.id}-${currentUid}`}
    player={p}
    rating={ratings.find((x) => x.playerId === p.id && x.coachUid === currentUid)}
    onChange={updateRating}
  />
) : (
  <div className="record-fields">
    {(selectedEvent === "sprint50" || selectedEvent === "turn" || selectedEvent === "dribble") && (
      <label>
        タイム（秒）
        <NumberInput
          key={`${p.id}-${selectedEvent}-value`}
          step="0.01"
          value={r?.value}
          onCommit={(val) => updateRecord(p, selectedEvent, { value: val })}
        />
      </label>
    )}

    {selectedEvent === "shuttle" && (
      <label>
        回数
        <NumberInput
          key={`${p.id}-${selectedEvent}-value`}
          step="1"
          value={r?.value}
          onCommit={(val) => updateRecord(p, selectedEvent, { value: val })}
        />
      </label>
    )}

    {selectedEvent === "juggling" && (
      <>
        <label>
          1回目
          <NumberInput
            key={`${p.id}-${selectedEvent}-attempt1`}
            step="1"
            value={r?.attempt1}
            onCommit={(val) => updateRecord(p, selectedEvent, { attempt1: val })}
          />
        </label>
        <label>
          2回目
          <NumberInput
            key={`${p.id}-${selectedEvent}-attempt2`}
            step="1"
            value={r?.attempt2}
            onCommit={(val) => updateRecord(p, selectedEvent, { attempt2: val })}
          />
        </label>
      </>
    )}

    {selectedEvent === "throwIn" && (
      <div className="throw-grid">
        {[0, 1, 2].map((i) => (
          <div className="throw-attempt" key={i}>
            <b>{i + 1}回目</b>
            <label>
              宣言
              <select
                value={r?.throws?.[i]?.declared ?? "far"}
                onChange={(e) => {
                  const arr = [0, 1, 2].map((j) => r?.throws?.[j] ?? { declared: "far" as Cone, result: "miss" as ThrowResult });
                  arr[i] = { ...arr[i], declared: e.target.value as Cone };
                  updateRecord(p, selectedEvent, { throws: arr });
                }}
              >
                {Object.entries(coneLabels).map(([v, l]) => (
                  <option value={v} key={v}>{l}</option>
                ))}
              </select>
            </label>
            <label>
              結果
              <select
                value={r?.throws?.[i]?.result ?? "miss"}
                onChange={(e) => {
                  const arr = [0, 1, 2].map((j) => r?.throws?.[j] ?? { declared: "far" as Cone, result: "miss" as ThrowResult });
                  arr[i] = { ...arr[i], result: e.target.value as ThrowResult };
                  updateRecord(p, selectedEvent, { throws: arr });
                }}
              >
                {Object.entries(resultLabels).map(([v, l]) => (
                  <option value={v} key={v}>{l}</option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>
    )}

    {selectedEvent === "dribble" && (
      <label>
        技術評価
        <select
          value={r?.technical ?? ""}
          onChange={(e) =>
            updateRecord(p, selectedEvent, {
              technical: e.target.value === "" ? undefined : Number(e.target.value),
            })
          }
        >
          <option value="">未評価</option>
          <option value="5">5点：非常に良い</option>
          <option value="4">4点：良い</option>
          <option value="3">3点：普通</option>
          <option value="2">2点：やや不足</option>
          <option value="1">1点：不足</option>
        </select>
      </label>
    )}

    <div className="score-cell">
      <small>順位 / 得点</small>
      <b>
        {rank
          ? `${rank}位 / ${rankPoints(rank)}点`
          : selectedEvent === "throwIn"
            ? `${r ? eventScore(players, records, p, selectedEvent) : 0}点`
            : selectedEvent === "juggling"
              ? `${r ? eventScore(players, records, p, selectedEvent) : 0}点`
              : "—"}
      </b>
      {selectedEvent === "dribble" && <small>技術点 {r?.technical ?? 0}点</small>}
    </div>
  </div>
)}
  </div>
            </article>;
          })}</div>
        </section>
      </>}

       {tab === "ranking" && (
  <section className="panel">
    <div className="panel-head">
      <div>
        <h2>総合ランキング</h2>
        <p>数値6項目（最大36点）＋試合評価の全コーチ合計（例：6人で最大30点）の順です。</p>
      </div>
    </div>
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>順位</th>
            <th>選手</th>
            {numericEventOrder.map((e) => (
              <th key={e}>{eventNames[e]}</th>
            ))}
            <th>試合評価</th>
            <th>合計</th>
          </tr>
        </thead>
<tbody>
  {sorted.map((p, i) => {
    const gTotal = gameTotalFor(p);
    const gCount = gameCountFor(p);
    const total = numericTotal(players, records, p) + gTotal;
    return (
      <tr key={p.id}>
        <td>{i + 1}</td>
        <td><b>{p.name}</b></td>
        {numericEventOrder.map((e) => (
          <td key={e}>{eventScore(players, records, p, e)}</td>
        ))}
        <td>{gTotal}点（{gCount}人）</td>
        <td><b>{total}点</b></td>
      </tr>
    );
  })}
</tbody>
      </table>
    </div>

    {/* ▼ ここに入れる（管理者のみ全コーチコメントを表示） */}
    {isAdmin && (
      <div className="admin-comments">
        <h3>全コーチコメント（管理者のみ）</h3>
        {sorted.map((p) => {
          const playerComments = ratings.filter(
            (r) => r.playerId === p.id && r.comment?.trim()
          );
          if (playerComments.length === 0) return null;
          return (
            <div key={p.id} className="admin-player-comments">
              <b>{p.name}</b>
              {playerComments.map((r) => (
                <div key={`${r.playerId}_${r.coachUid}`}>
                  <small>
                    {r.coachName || r.coachEmail || r.coachUid}（{r.game || "未評価"}）
                  </small>
                  <p>{r.comment}</p>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    )}

  </section>
)}
       {tab==="players" && <section className="panel"><div className="panel-head"><div><h2>選手管理</h2><p>選手名を登録・編集できます。</p></div></div><div className="add-player"><input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="選手名を入力"/><button className="primary" onClick={addPlayer}>選手を追加</button></div>{players.map(p=><div className="manage-row" key={p.id}><span className="number">{p.number}</span><input value={p.name} onChange={e=>{const next=players.map(x=>x.id===p.id?{...x,name:e.target.value}:x);setPlayers(next);if(db&&user)setDoc(doc(db,"players",p.id),{...p,name:e.target.value},{merge:true});}}/></div>)}</section>}
      <footer>IO KICKERS SELECTION MANAGER <span>評価データはコーチごとに管理</span></footer>
    </main>
  </div>;
}

function RatingEditor({
  player,
  rating,
  onChange,
}: {
  player: Player;
  rating?: CoachRating;
  onChange: (p: Player, patch: Partial<CoachRating>) => Promise<void>;
}) {
  const [comment, setComment] = useState(rating?.comment ?? "");

  // 他端末の更新や選手切り替え時だけローカル表示を同期
  useEffect(() => {
    setComment(rating?.comment ?? "");
  }, [player.id, rating?.comment]);

  return (
    <div className="rating-box">
      <label>
        試合評価
        <select
          value={rating?.game ?? ""}
          onChange={(e) => onChange(player, { game: e.target.value as CoachRating["game"] })}
        >
          <option value="">未評価</option>
          <option value="A">A（5点）</option>
          <option value="B">B（3点）</option>
          <option value="C">C（1点）</option>
        </select>
      </label>
      <label className="comment">
        コーチコメント
        <textarea
          rows={2}
          placeholder="選手の特徴・課題など"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          onBlur={() => {
            if (comment !== (rating?.comment ?? "")) {
              onChange(player, { comment });
            }
          }}
        />
      </label>
    </div>
  );
}

function NumberInput({
  value,
  step = "0.01",
  placeholder = "未入力",
  onCommit,
}: {
  value: number | undefined;
  step?: string;
  placeholder?: string;
  onCommit: (next: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));

  useEffect(() => {
    setText(value === undefined ? "" : String(value));
  }, [value]);

  return (
    <input
      type="number"
      inputMode={step === "1" ? "numeric" : "decimal"}
      min="0"
      step={step}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const trimmed = text.trim();
        if (trimmed === "") {
          onCommit(undefined);
          return;
        }
        const num = Number(trimmed);
        if (!Number.isNaN(num)) {
          onCommit(step === "1" ? Math.floor(num) : num);
        }
      }}
    />
  );
}