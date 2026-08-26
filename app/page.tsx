"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarDays, Clipboard, Home, Moon, Settings, Sun, User, Users } from "lucide-react";
import { CHECKLISTS } from "@/lib/checklists";
import { addWeeks, formatRange, startOfWeekMonday, toDateKey, weekId } from "@/lib/date";
import {
  addRoommateAsAdmin,
  createApartment,
  getApartment,
  getChecklistProgress,
  getRoommate,
  getRoommates,
  getWeeklyAssignment,
  joinApartment,
  markComplete,
  removeRoommateAsAdmin,
  saveChecklistProgress,
  saveInitialRotation,
  saveWeeklyOverride,
} from "@/lib/firestoreService";
import { hasFirebaseConfig } from "@/lib/firebase";
import { clearLocalIdentity, getLocalIdentity, setLocalIdentity } from "@/lib/localIdentity";
import { activeRoommates, calculatedAssignments, mergeWeeklyRecord, validateAssignments } from "@/lib/rotation";
import { Apartment, AssignmentMap, Chore, Roommate, WeeklyAssignment } from "@/types/domain";

type View = "home" | "week" | "roommates" | "apartment" | "checklist" | "kitchenInstructions" | "bathroomInstructions";
type InstructionStep = { text: string; details?: string[] };

const CHORE_LABEL: Record<Chore, string> = { kitchen: "🍽️ Kitchen", bathroom: "🚽 Bathroom", rest: "😴 Rest" };
const CHORE_BUTTON_LABEL: Record<Exclude<Chore, "rest">, string> = { kitchen: "Kitchen", bathroom: "Bathroom" };
const CHORE_ORDER: Record<Chore, number> = { kitchen: 0, bathroom: 1, rest: 2 };
const CHORE_STYLE: Record<Chore, string> = {
  kitchen: "chore-kitchen",
  bathroom: "chore-bathroom",
  rest: "chore-rest",
};

const KITCHEN_INSTRUCTIONS: InstructionStep[] = [
  { text: "Clean the kitchen counter with a clean black fiber towel." },
  { text: "Wash the dish tray. Use hot water." },
  {
    text: "Give the sink a thorough rinse.",
    details: [
      "Wash the soap holder too. It accumulates dirty sponge water that is prone to growing bacteria.",
    ],
  },
  { text: "Clean the inside of the microwave." },
  {
    text: "Clean the stove.",
    details: [
      "Take the burner grids off the stove.",
      "Use the sponge under the sink, not the dish sponge, and use dish soap to clean the top of the stove.",
      "Dry the soapy residue with paper towels until clean.",
    ],
  },
    {
    text: "Clean the table top.",
  },
  {
    text: "Sweep and mop the floor.",
    details: [
      "Put the chairs up on the table.",
      "Move the trash and recycling bins to the entrance hallway so the floor can be cleaned thoroughly.",
      "Before mopping, make sure the mop head is clean.",
    ],
  },
  { text: "Replace all of the towels in the kitchen for clean ones." },
  { text: "Take out the trash and the recycling downstairs." },
];

const BATHROOM_INSTRUCTIONS: InstructionStep[] = [
  {
    text: "Clean the toilet.",
    details: [
      "Put Ajax and toilet cleaning solution inside the toilet bowl and let it sit for about 5 minutes.",
      "Spray the rest of the toilet with Lysol or another disinfecting solution, then clean it off using paper towels.",
      "Scrub the inside of the toilet bowl thoroughly using the toilet brush.",
    ],
  },
  {
    text: "Clean the sink.",
    details: [
      "Use the sponge under the bathroom sink and Ajax to give the sink a rinse.",
      "Use a clean black fiber towel to dry the soapy residue and rinse the towel as needed to clean the surface.",
    ],
  },
  {
    text: "Sweep and mop the floor.",
    details: [
      "Move the trash can, toilet plunger, toilet brush, and bath rug out of the way before sweeping and mopping.",
    ],
  },
    {text: "Clean the bath rug using the vaccum."},
  { text: "Take out the trash." },
];

const SHOWER_BATHTUB_INSTRUCTIONS = [
  "Remove shower and corner shelves as well as any other products/items that might be in the way.",
  "Spray walls and bathtub with hot water.",
  "Sprinkle Ajax powder and hydrogen peroxide and let it sit for a couple of minutes to soften the grime.",
  "Scrub thoroughly using a sponge and brush to eliminate build up.",
  "Rinse with hot water until clean.",
];

type Theme = "light" | "dark";

export default function App() {
  const [apartment, setApartment] = useState<Apartment | null>(null);
  const [me, setMe] = useState<Roommate | null>(null);
  const [roommates, setRoommates] = useState<Roommate[]>([]);
  const [weekly, setWeekly] = useState<WeeklyAssignment | null>(null);
  const [weekStart, setWeekStart] = useState(() => weekId(new Date()));
  const [view, setView] = useState<View>("home");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [checklistTarget, setChecklistTarget] = useState<{ roommateId: string; chore: "kitchen" | "bathroom" } | null>(null);
  const [theme, setTheme] = useTheme();

  const active = useMemo(() => activeRoommates(roommates), [roommates]);
  const isAdmin = Boolean(me?.id && apartment?.adminRoommateId === me.id);

  async function load(identity = getLocalIdentity(), requestedWeek = weekStart) {
    setError("");
    if (!identity) {
      setLoading(false);
      return;
    }
    try {
      const [apt, roommate] = await Promise.all([getApartment(identity.apartmentId), getRoommate(identity.roommateId)]);
      if (!apt || !roommate || !roommate.active) {
        clearLocalIdentity();
        setApartment(null);
        setMe(null);
        setRoommates([]);
        setWeekly(null);
        return;
      }
      const members = await getRoommates(apt.id);
      setApartment(apt);
      setMe(roommate);
      setRoommates(members);
      if (apt.initialRotation && apt.scheduleStartDate) {
        const override = await getWeeklyAssignment(apt.id, requestedWeek);
        const base = calculatedAssignments(apt.initialRotation, apt.scheduleStartDate, requestedWeek);
        setWeekly(mergeWeeklyRecord(requestedWeek, base, override));
      } else {
        setWeekly(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load apartment.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (apartment) void load(undefined, weekStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart]);

  if (!hasFirebaseConfig()) {
    return (
      <Shell>
        <Panel title="Firebase setup needed">
          <p className="text-muted text-sm">
            Add the `NEXT_PUBLIC_FIREBASE_*` values from `.env.example` in Vercel and your local `.env.local`.
          </p>
        </Panel>
      </Shell>
    );
  }

  if (loading) return <Shell><p className="text-muted text-sm">Loading Clean Schej...</p></Shell>;
  if (!apartment || !me) return <Onboarding onDone={(identity) => load(identity)} />;

  return (
    <Shell>
      <header className="app-header flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="app-brand text-muted">Clean Schej</p>
          <h1 className="app-title font-semibold">{apartment.name}</h1>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <nav className="nav-shell grid flex-1 grid-cols-4 gap-1 rounded-2xl p-1 sm:gap-2">
            <NavButton active={view === "home"} onClick={() => setView("home")} icon={<Home size={18} />} label="Home" />
            <NavButton active={view === "week"} onClick={() => setView("week")} icon={<CalendarDays size={18} />} label="Week" />
            <NavButton active={view === "roommates"} onClick={() => setView("roommates")} icon={<Users size={18} />} label="Roommates" />
            <NavButton active={view === "apartment"} onClick={() => setView("apartment")} icon={<Settings size={18} />} label="Apartment" />
          </nav>
          <ThemeToggle theme={theme} setTheme={setTheme} />
        </div>
      </header>
      {error && <Message tone="error">{error}</Message>}
      {success && <Message tone="success">{success}</Message>}
      {view === "home" && (
        <HomeScreen
          onKitchenInstructions={() => setView("kitchenInstructions")}
          onBathroomInstructions={() => setView("bathroomInstructions")}
          onWeeklyView={() => setView("week")}
        />
      )}
      {view === "kitchenInstructions" && (
        <InstructionScroll title="Cleaning the Kitchen" timeEstimate="40 minutes" steps={KITCHEN_INSTRUCTIONS} onBack={() => setView("home")} />
      )}
      {view === "bathroomInstructions" && (
        <InstructionScroll
          title="Cleaning the Restroom"
          steps={BATHROOM_INSTRUCTIONS}
          extraInstructions={{
            note: "💡 If the shower, bathtub, or both are dirty please give it a wash. This should happen about once a month.",
            summary: "Shower and bathtub instructions",
            steps: SHOWER_BATHTUB_INSTRUCTIONS,
          }}
          onBack={() => setView("home")}
        />
      )}
      {view === "week" && (
        <WeeklyView
          apartment={apartment}
          roommates={active}
          weekly={weekly}
          weekStart={weekStart}
          meId={me.id}
          minWeek={toDateKey(startOfWeekMonday(new Date(apartment.createdAt)))}
          isAdmin={isAdmin}
          onWeekChange={setWeekStart}
          onOpenChecklist={(roommateId, chore) => {
            setChecklistTarget({ roommateId, chore });
            setView("checklist");
          }}
          onSaved={() => load(undefined, weekStart)}
          setError={setError}
          setSuccess={setSuccess}
        />
      )}
      {view === "checklist" && weekly && checklistTarget && (
        <ChecklistView
          apartmentId={apartment.id}
          meId={me.id}
          weekly={weekly}
          target={checklistTarget}
          onBack={() => setView("week")}
          onCompleted={() => {
            setSuccess("Chore completed.");
            setView("week");
            void load(undefined, weekStart);
          }}
          setError={setError}
        />
      )}
      {view === "roommates" && (
        <RoommatesView
          apartment={apartment}
          me={me}
          roommates={roommates}
          isAdmin={isAdmin}
          onSaved={() => load(undefined, weekStart)}
          setError={setError}
          setSuccess={setSuccess}
        />
      )}
      {view === "apartment" && (
        <Panel title="Apartment">
          <CopyCode code={apartment.inviteCode} />
          <button
            className="btn-secondary mt-4 w-full rounded-xl px-4 py-3 text-sm font-medium"
            onClick={() => {
              clearLocalIdentity();
              location.reload();
            }}
          >
            Reset this browser
          </button>
        </Panel>
      )}
    </Shell>
  );
}

function HomeScreen(props: {
  onKitchenInstructions: () => void;
  onBathroomInstructions: () => void;
  onWeeklyView: () => void;
}) {
  return (
    <section className="home-screen space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <button className="home-action chore-kitchen" onClick={props.onKitchenInstructions}>
          <BookOpen size={24} />
          <span>Instructions for the Kitchen</span>
        </button>
        <button className="home-action chore-bathroom" onClick={props.onBathroomInstructions}>
          <BookOpen size={24} />
          <span>Instructions for the Restroom</span>
        </button>
        <button className="home-action control" onClick={props.onWeeklyView}>
          <CalendarDays size={24} />
          <span>Weekly View</span>
        </button>
      </div>
    </section>
  );
}

function InstructionScroll(props: {
  title: string;
  timeEstimate?: string;
  steps: InstructionStep[];
  extraInstructions?: {
    note: string;
    summary: string;
    steps: string[];
  };
  onBack: () => void;
}) {
  return (
    <section className="space-y-4">
      <div className="scroll-panel">
        <div className="scroll-edge scroll-edge-top" />
        <div className="scroll-content">
          <p className="scroll-kicker">Clean Schej</p>
          <h2>{props.title}</h2>
          {props.timeEstimate && <p className="scroll-estimate">Time Estimate: {props.timeEstimate}</p>}
          <ol>
            {props.steps.map((step) => (
              <li key={step.text}>
                <span>{step.text}</span>
                {step.details && (
                  <ul>
                    {step.details.map((detail) => (
                      <li key={detail}>{detail}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
          {props.extraInstructions && (
            <div className="scroll-callout">
              <p>{props.extraInstructions.note}</p>
              <details>
                <summary>{props.extraInstructions.summary}</summary>
                <ol>
                  {props.extraInstructions.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </details>
            </div>
          )}
        </div>
        <div className="scroll-edge scroll-edge-bottom" />
      </div>
      <button className="btn-secondary w-full rounded-xl px-4 py-3 text-sm font-medium" onClick={props.onBack}>
        Back Home
      </button>
    </section>
  );
}

function Onboarding({ onDone }: { onDone: (identity: { apartmentId: string; roommateId: string }) => void }) {
  const [mode, setMode] = useState<"create" | "join">("create");
  const [apartmentName, setApartmentName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [createdCode, setCreatedCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useTheme();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (!displayName.trim() || (mode === "create" && !apartmentName.trim()) || (mode === "join" && !code.trim())) {
        throw new Error("Please fill in the required fields.");
      }
      const result =
        mode === "create"
          ? await createApartment(apartmentName.trim(), displayName.trim())
          : await joinApartment(code.trim(), displayName.trim());
      setLocalIdentity({ apartmentId: result.apartment.id, roommateId: result.roommate.id });
      if (mode === "create") setCreatedCode(result.apartment.inviteCode);
      onDone({ apartmentId: result.apartment.id, roommateId: result.roommate.id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not continue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <div className="mx-auto max-w-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight">Clean Schej</h1>
            <p className="text-muted mt-3 text-sm">A simple weekly cleaning rotation for three roommates.</p>
          </div>
          <ThemeToggle theme={theme} setTheme={setTheme} />
        </div>
        <div className="surface mt-8 grid grid-cols-2 gap-2 rounded-2xl p-1">
          <button className={tabClass(mode === "create")} onClick={() => setMode("create")}>Create</button>
          <button className={tabClass(mode === "join")} onClick={() => setMode("join")}>Join</button>
        </div>
        <form onSubmit={submit} className="panel mt-4 p-5">
          {mode === "create" && <TextInput label="Apartment name" value={apartmentName} onChange={setApartmentName} />}
          {mode === "join" && <TextInput label="Invitation code" value={code} onChange={setCode} />}
          <TextInput label="Your display name" value={displayName} onChange={setDisplayName} />
          {error && <Message tone="error">{error}</Message>}
          {createdCode && <CopyCode code={createdCode} />}
          <button disabled={busy} className="btn-primary mt-4 w-full rounded-xl px-4 py-3 font-medium">
            {busy ? "Working..." : mode === "create" ? "Create Apartment" : "Join Apartment"}
          </button>
        </form>
      </div>
    </Shell>
  );
}

function WeeklyView(props: {
  apartment: Apartment;
  roommates: Roommate[];
  weekly: WeeklyAssignment | null;
  weekStart: string;
  meId: string;
  minWeek: string;
  isAdmin: boolean;
  onWeekChange: (week: string) => void;
  onOpenChecklist: (roommateId: string, chore: "kitchen" | "bathroom") => void;
  onSaved: () => void;
  setError: (message: string) => void;
  setSuccess: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [assignments, setAssignments] = useState<AssignmentMap>({});
  const needsSetup = props.roommates.length === 3 && (!props.apartment.initialRotation || !props.apartment.scheduleStartDate);

  useEffect(() => {
    if (props.weekly) {
      setAssignments(Object.fromEntries(Object.entries(props.weekly.assignments).map(([id, value]) => [id, value.chore])));
    } else if (props.roommates.length === 3) {
      setAssignments(Object.fromEntries(props.roommates.map((roommate, index) => [roommate.id, ["kitchen", "bathroom", "rest"][index] as Chore])));
    }
  }, [props.weekly, props.roommates]);

  async function saveRotation() {
    try {
      if (needsSetup) await saveInitialRotation(props.apartment.id, props.apartment.adminRoommateId, assignments);
      else await saveWeeklyOverride(props.apartment.id, props.weekStart, assignments, props.roommates.map((item) => item.id));
      props.setSuccess(needsSetup ? "Rotation started." : "Weekly override saved.");
      setEditing(false);
      props.onSaved();
    } catch (err) {
      props.setError(err instanceof Error ? err.message : "Could not save assignments.");
    }
  }

  if (props.roommates.length < 3) {
    return (
      <Panel title={`${props.roommates.length} of 3 roommates joined`}>
        <p className="text-muted mb-4 text-sm">
          Weekly view will be accessible once all 3 roommates have joined the apartment.
        </p>
        <MemberSlots roommates={props.roommates} />
        <CopyCode code={props.apartment.inviteCode} />
      </Panel>
    );
  }

  if (needsSetup && !props.isAdmin) {
    return <Panel title="Waiting for rotation"><p className="text-muted text-sm">The admin needs to set the first week.</p></Panel>;
  }

  if (needsSetup || editing) {
    return (
      <Panel title={needsSetup ? "Set First Rotation" : "Edit This Week"}>
        <div className="space-y-3">
          {props.roommates.map((roommate) => (
            <label key={roommate.id} className="control flex items-center justify-between gap-3 rounded-xl p-3">
              <span className="font-medium">{roommate.displayName}</span>
              <select
                className="control rounded-lg px-3 py-2"
                value={assignments[roommate.id] ?? "rest"}
                onChange={(event) => setAssignments({ ...assignments, [roommate.id]: event.target.value as Chore })}
              >
                <option value="kitchen">Kitchen</option>
                <option value="bathroom">Bathroom</option>
                <option value="rest">Rest</option>
              </select>
            </label>
          ))}
        </div>
        <button className="btn-primary mt-4 w-full rounded-xl px-4 py-3 font-medium" onClick={saveRotation}>
          Save Assignments
        </button>
        {!needsSetup && <button className="btn-secondary mt-2 w-full rounded-xl px-4 py-3" onClick={() => setEditing(false)}>Cancel</button>}
      </Panel>
    );
  }

  if (!props.weekly) return null;
  const beforeCreated = props.weekStart <= props.minWeek;
  const currentWeek = weekId(new Date());
  const isCurrentWeek = props.weekStart === currentWeek;
  const roommatesByChore = [...props.roommates].sort((a, b) => {
    const choreA = props.weekly?.assignments[a.id]?.chore ?? "rest";
    const choreB = props.weekly?.assignments[b.id]?.chore ?? "rest";
    return CHORE_ORDER[choreA] - CHORE_ORDER[choreB];
  });
  const myAssignment = props.weekly.assignments[props.meId];
  const myChecklistChore = myAssignment?.chore === "kitchen" || myAssignment?.chore === "bathroom" ? myAssignment.chore : null;
  return (
    <section className="space-y-4">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
        <button disabled={beforeCreated} className="btn-secondary rounded-xl px-3 py-2 disabled:opacity-40" onClick={() => props.onWeekChange(toDateKey(addWeeks(new Date(`${props.weekStart}T00:00:00`), -1)))}>Prev</button>
        <div className="text-center">
          <h2 className="font-semibold">{formatRange(props.weekStart)}</h2>
          {props.weekly.isOverride && <p className="text-xs" style={{ color: "var(--warning)" }}>Manually changed</p>}
          <button
            disabled={isCurrentWeek}
            className="btn-secondary mt-2 rounded-full px-3 py-1 text-xs font-medium disabled:opacity-40"
            onClick={() => props.onWeekChange(currentWeek)}
          >
            This Week
          </button>
        </div>
        <button className="btn-secondary rounded-xl px-3 py-2" onClick={() => props.onWeekChange(toDateKey(addWeeks(new Date(`${props.weekStart}T00:00:00`), 1)))}>Next</button>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {roommatesByChore.map((roommate) => {
          const assignment = props.weekly!.assignments[roommate.id];
          const chore = assignment?.chore ?? "rest";
          return (
            <article key={roommate.id} className={`rounded-2xl border p-4 shadow-sm ${CHORE_STYLE[chore]}`}>
              <h3 className="text-2xl font-semibold">{roommate.displayName}</h3>
              <p className="mt-2 text-xl font-semibold">{CHORE_LABEL[chore]}</p>
              <p className="text-muted mt-4 flex items-center gap-2 text-lg">
                <User size={20} />
                Assigned to {roommate.displayName}
              </p>
              {assignment?.completed && <p className="mt-3 rounded-full px-3 py-1 text-sm font-medium message-success">Completed</p>}
              {chore === "rest" && <p className="text-muted mt-4 text-sm">Enjoy your week off.</p>}
            </article>
          );
        })}
      </div>
      <button className="btn-secondary w-full rounded-xl px-4 py-3 text-sm font-medium" onClick={() => setEditing(true)}>
        Swap / Edit Assignments
      </button>
      {myChecklistChore && !myAssignment.completed && (
        <button
          className="btn-secondary w-full rounded-xl px-4 py-3 text-sm font-medium"
          onClick={() => props.onOpenChecklist(props.meId, myChecklistChore)}
        >
          Clean {CHORE_BUTTON_LABEL[myChecklistChore]}
        </button>
      )}
    </section>
  );
}

function ChecklistView(props: {
  apartmentId: string;
  meId: string;
  weekly: WeeklyAssignment;
  target: { roommateId: string; chore: "kitchen" | "bathroom" };
  onBack: () => void;
  onCompleted: () => void;
  setError: (message: string) => void;
}) {
  const list = CHECKLISTS[props.target.chore];
  const [checked, setChecked] = useState<string[]>([]);
  const complete = checked.length === list.items.length;
  const canAccess =
    props.meId === props.target.roommateId &&
    props.weekly.assignments[props.target.roommateId]?.chore === props.target.chore;

  useEffect(() => {
    if (!canAccess) {
      props.setError("Only the roommate assigned to this chore can access its checklist.");
      props.onBack();
      return;
    }
    getChecklistProgress(props.apartmentId, props.meId, props.weekly, props.weekly.weekStart, props.target.roommateId, props.target.chore)
      .then((progress) => setChecked(progress?.checkedItems ?? []))
      .catch(() => props.setError("Could not load checklist progress."));
  }, [canAccess, props.apartmentId, props.weekly, props.meId, props.onBack, props.setError, props.target.roommateId, props.target.chore]);

  async function toggle(itemId: string) {
    const next = checked.includes(itemId) ? checked.filter((id) => id !== itemId) : [...checked, itemId];
    setChecked(next);
    await saveChecklistProgress(props.apartmentId, props.meId, props.weekly, props.weekly.weekStart, props.target.roommateId, props.target.chore, next);
  }

  async function completeAllTasks() {
    const next = list.items.map((item) => item.id);
    setChecked(next);
    await saveChecklistProgress(props.apartmentId, props.meId, props.weekly, props.weekly.weekStart, props.target.roommateId, props.target.chore, next);
  }

  async function finish() {
    try {
      await markComplete(props.apartmentId, props.weekly, props.meId, props.target.roommateId);
      props.onCompleted();
    } catch (err) {
      props.setError(err instanceof Error ? err.message : "Could not mark complete.");
    }
  }

  return (
    <Panel title={list.title}>
      <p className="text-muted text-sm">Estimated time: {list.estimate}</p>
      <div className="mt-4">
        <div className="flex justify-between text-sm"><span>{checked.length} of {list.items.length} completed</span></div>
        <div className="progress-track mt-2 h-2 rounded-full"><div className="progress-fill h-2 rounded-full" style={{ width: `${(checked.length / list.items.length) * 100}%` }} /></div>
      </div>
      <button disabled={complete} className="btn-secondary mt-4 w-full rounded-xl px-4 py-3 text-sm font-medium disabled:opacity-50" onClick={completeAllTasks}>
        Complete All Tasks
      </button>
      <div className="mt-4 space-y-2">
        {list.items.map((item) => (
          <label key={item.id} className="control flex gap-3 rounded-xl p-3">
            <input className="mt-1 h-5 w-5" type="checkbox" checked={checked.includes(item.id)} onChange={() => toggle(item.id)} />
            <span><span className="block font-medium">{item.label}</span>{item.helper && <span className="text-muted text-sm">{item.helper}</span>}</span>
          </label>
        ))}
      </div>
      <button disabled={!complete} className="btn-primary mt-4 w-full rounded-xl px-4 py-3 font-medium" onClick={finish}>
        Mark Chore Complete
      </button>
      <button className="btn-secondary mt-2 w-full rounded-xl px-4 py-3" onClick={props.onBack}>Back</button>
    </Panel>
  );
}

function RoommatesView(props: {
  apartment: Apartment;
  me: Roommate;
  roommates: Roommate[];
  isAdmin: boolean;
  onSaved: () => void;
  setError: (message: string) => void;
  setSuccess: (message: string) => void;
}) {
  const [name, setName] = useState("");
  async function add() {
    try {
      await addRoommateAsAdmin(props.me.id, props.apartment.id, name.trim());
      setName("");
      props.setSuccess("Roommate added.");
      props.onSaved();
    } catch (err) {
      props.setError(err instanceof Error ? err.message : "Could not add roommate.");
    }
  }
  async function remove(roommate: Roommate) {
    if (!confirm(`Remove ${roommate.displayName}? Historical records will remain.`)) return;
    try {
      await removeRoommateAsAdmin(props.me.id, roommate);
      props.setSuccess("Roommate removed. Set a new rotation after adding a replacement.");
      props.onSaved();
    } catch (err) {
      props.setError(err instanceof Error ? err.message : "Could not remove roommate.");
    }
  }
  return (
    <Panel title="Roommates">
      <div className="space-y-2">
        {props.roommates.map((roommate) => (
          <div key={roommate.id} className="control flex items-center justify-between rounded-xl p-3">
            <div>
              <p className="font-medium">{roommate.displayName}</p>
              <p className="text-muted text-xs">{roommate.active ? roommate.isAdmin ? "Admin" : "Roommate" : "Removed"}</p>
            </div>
            {props.isAdmin && roommate.active && !roommate.isAdmin && <button className="rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid var(--danger)", color: "var(--danger)" }} onClick={() => remove(roommate)}>Remove</button>}
          </div>
        ))}
      </div>
      {props.isAdmin && (
        <div className="mt-4 flex gap-2">
          <input className="control min-w-0 flex-1 rounded-xl px-3 py-3" placeholder="Add roommate" value={name} onChange={(event) => setName(event.target.value)} />
          <button className="btn-primary rounded-xl px-4 py-3" onClick={add}>Add</button>
        </div>
      )}
    </Panel>
  );
}

function MemberSlots({ roommates }: { roommates: Roommate[] }) {
  const slots = [...roommates, ...Array.from({ length: Math.max(0, 3 - roommates.length) }, (_, index) => ({
    id: `empty-${index}`,
    displayName: "Open slot",
    isAdmin: false,
    active: false,
    apartmentId: "",
    joinedAt: "",
  } satisfies Roommate))];

  return (
    <div className="mb-4 grid gap-2 sm:grid-cols-3">
      {slots.map((roommate) => (
        <div
          key={roommate.id}
          className={`rounded-xl border p-3 ${roommate.active ? "chore-kitchen" : "control border-dashed"}`}
        >
          <p className="font-medium">{roommate.displayName}</p>
          <p className="text-muted text-xs">{roommate.active ? roommate.isAdmin ? "Admin" : "Roommate" : "Waiting"}</p>
        </div>
      ))}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="app-shell min-h-screen"><div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">{children}</div></main>;
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="panel p-4"><h2 className="mb-3 text-xl font-semibold">{title}</h2>{children}</section>;
}

function TextInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="mt-3 block text-sm font-medium">{label}<input className="control mt-1 w-full rounded-xl px-3 py-3" value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}

function Message({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  return <p className={`my-3 rounded-xl px-3 py-2 text-sm ${tone === "error" ? "message-error" : "message-success"}`}>{children}</p>;
}

function CopyCode({ code }: { code: string }) {
  return (
    <div className="control rounded-xl p-3">
      <p className="text-muted text-xs">Invitation code</p>
      <div className="mt-2 flex items-center gap-2">
        <strong className="flex-1 text-2xl tracking-wider">{code}</strong>
        <button className="btn-secondary rounded-xl p-3" title="Copy code" onClick={() => navigator.clipboard.writeText(code)}><Clipboard size={18} /></button>
      </div>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return <button className={`nav-button flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm ${active ? "nav-button-active" : ""}`} onClick={onClick}>{icon}{label}</button>;
}

function tabClass(active: boolean): string {
  return `rounded-xl px-3 py-2 text-sm font-medium ${active ? "nav-button-active" : "nav-button"}`;
}

function ThemeToggle({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      className="btn-secondary flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
      title={`Switch to ${next} theme`}
      onClick={() => setTheme(next)}
      type="button"
    >
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const saved = localStorage.getItem("clean-schej-theme") as Theme | null;
    const system = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    const initial = saved === "dark" || saved === "light" ? saved : system;
    setThemeState(initial);
    document.documentElement.dataset.theme = initial;
  }, []);

  function setTheme(next: Theme) {
    setThemeState(next);
    localStorage.setItem("clean-schej-theme", next);
    document.documentElement.dataset.theme = next;
  }

  return [theme, setTheme];
}
