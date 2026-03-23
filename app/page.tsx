"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Plus, Users, Calendar, User, CalendarCheck } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type TimeSlot = string; // "day-hour", e.g. "0-9" = Monday 9am
type GroupId = string;

type Member = {
  id: string;
  name: string;
  color: string;
  availability: TimeSlot[];
};

type GroupData = {
  groupId: GroupId;
  memberIds: string[];
};

// ─── Constants ────────────────────────────────────────────────────────────────

const DAYS = ["週一", "週二", "週三", "週四", "週五"];
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
const COLORS = [
  "bg-orange-500",
  "bg-pink-500",
  "bg-teal-500",
  "bg-indigo-500",
  "bg-red-500",
  "bg-yellow-500",
  "bg-cyan-500",
];

const slot = (day: number, hour: number): TimeSlot => `${day}-${hour}`;

// Storage keys for auth and registry
const STORAGE_USERS_KEY = "meetflow_users";
const STORAGE_CURRENT_USER_KEY = "meetflow_current_user";
const STORAGE_GROUP_INDEX_KEY = "meetflow_groups_index";
const STORAGE_GROUP_KEY_PREFIX = "meetflow_group_";

// Safe helpers for localStorage access
function readUsersFromStorage(): string[] {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_USERS_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeUsersToStorage(users: string[]) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(Array.from(new Set(users))));
  } catch {
    // ignore write failures for demo-level auth
  }
}

function readCurrentUserFromStorage(): string | null {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_CURRENT_USER_KEY) : null;
    if (!raw) return null;
    const val = String(raw).trim();
    return val.length > 0 ? val : null;
  } catch {
    return null;
  }
}

function writeCurrentUserToStorage(username: string | null) {
  try {
    if (typeof window === "undefined") return;
    if (!username || username.trim().length === 0) {
      window.localStorage.removeItem(STORAGE_CURRENT_USER_KEY);
    } else {
      window.localStorage.setItem(STORAGE_CURRENT_USER_KEY, username.trim());
    }
  } catch {
    // ignore write failures for demo-level auth
  }
}

// ─── Group storage helpers (demo persistence) ─────────────────────────────────
function getGroupStorageKey(groupId: GroupId): string {
  return `${STORAGE_GROUP_KEY_PREFIX}${groupId}`;
}

function readGroupsIndexFromStorage(): GroupId[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage.getItem(STORAGE_GROUP_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeGroupsIndexToStorage(groupIds: GroupId[]) {
  try {
    if (typeof window === "undefined") return;
    const unique = Array.from(new Set(groupIds)).filter((x) => x && x.trim().length > 0);
    window.localStorage.setItem(STORAGE_GROUP_INDEX_KEY, JSON.stringify(unique));
  } catch {
    // ignore
  }
}

function readGroupFromStorage(groupId: GroupId): GroupData | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(getGroupStorageKey(groupId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const memberIds = Array.isArray(parsed.memberIds)
      ? parsed.memberIds.filter((x: unknown) => typeof x === "string")
      : [];
    const id = typeof parsed.groupId === "string" ? parsed.groupId : groupId;
    return { groupId: id, memberIds };
  } catch {
    return null;
  }
}

function writeGroupToStorage(group: GroupData) {
  try {
    if (typeof window === "undefined") return;
    const key = getGroupStorageKey(group.groupId);
    window.localStorage.setItem(key, JSON.stringify(group));
    const idx = readGroupsIndexFromStorage();
    if (!idx.includes(group.groupId)) {
      writeGroupsIndexToStorage([...idx, group.groupId]);
    }
  } catch {
    // ignore
  }
}

function deleteGroupFromStorage(groupId: GroupId) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(getGroupStorageKey(groupId));
    const idx = readGroupsIndexFromStorage().filter((id) => id !== groupId);
    writeGroupsIndexToStorage(idx);
  } catch {
    // ignore
  }
}

function getMemberIdFromUsername(username: string): string {
  return `user:${username.trim()}`;
}

function buildAvailabilityExcludingDay(excludedDayIndex: number): TimeSlot[] {
  // Build all slots across DAYS/HOURS except the excluded day index (0..4)
  const slots: TimeSlot[] = [];
  for (let d = 0; d < DAYS.length; d++) {
    if (d === excludedDayIndex) continue;
    for (const h of HOURS) {
      slots.push(slot(d, h));
    }
  }
  return slots;
}

// ─── Fake initial data ────────────────────────────────────────────────────────
const INITIAL_MEMBERS: Member[] = [
  {
    id: "me",
    name: "我",
    color: "bg-blue-500",
    availability: [
      slot(0, 9), slot(0, 10), slot(0, 11),
      slot(0, 14), slot(0, 15), slot(0, 16),
      slot(2, 9), slot(2, 10), slot(2, 11),
      slot(3, 14), slot(3, 15), slot(3, 16),
      slot(4, 9), slot(4, 10),
    ],
  },
  {
    id: "xiao-liang",
    name: "小梁",
    color: "bg-green-500",
    availability: [
      slot(0, 9), slot(0, 10), slot(0, 11),
      slot(2, 9), slot(2, 10), slot(2, 11),
      slot(2, 14), slot(2, 15), slot(2, 16),
      slot(4, 9), slot(4, 10),
    ],
  },
  {
    id: "lu-lu",
    name: "盧盧",
    color: "bg-purple-500",
    availability: [
      slot(1, 10), slot(1, 11), slot(1, 12),
      slot(2, 9), slot(2, 10), slot(2, 11),
      slot(3, 14), slot(3, 15),
    ],
  },
  // Pre-seeded amy1..amy5 with weekday-exclusion patterns
  {
    id: "amy1",
    name: "amy1",
    color: "bg-orange-500",
    availability: buildAvailabilityExcludingDay(0), // exclude Monday
  },
  {
    id: "amy2",
    name: "amy2",
    color: "bg-pink-500",
    availability: buildAvailabilityExcludingDay(1), // exclude Tuesday
  },
  {
    id: "amy3",
    name: "amy3",
    color: "bg-teal-500",
    availability: buildAvailabilityExcludingDay(2), // exclude Wednesday
  },
  {
    id: "amy4",
    name: "amy4",
    color: "bg-indigo-500",
    availability: buildAvailabilityExcludingDay(3), // exclude Thursday
  },
  {
    id: "amy5",
    name: "amy5",
    color: "bg-red-500",
    availability: buildAvailabilityExcludingDay(4), // exclude Friday
  },
];

// ─── Schedule Grid Component ──────────────────────────────────────────────────

function ScheduleGrid({
  availability,
  onToggle,
  emerald = false,
}: {
  availability: TimeSlot[];
  onToggle?: (day: number, hour: number) => void;
  emerald?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr>
            <th className="w-14" />
            {DAYS.map((d) => (
              <th key={d} className="p-2 text-center font-medium text-sm">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {HOURS.map((h) => (
            <tr key={h}>
              <td className="text-right pr-3 text-muted-foreground text-xs py-0.5 whitespace-nowrap">
                {h}:00
              </td>
              {DAYS.map((_, d) => {
                const s = slot(d, h);
                const active = availability.includes(s);
                const cellClass = active
                  ? emerald
                    ? "bg-emerald-400 border-emerald-400"
                    : "bg-primary border-primary"
                  : "bg-muted border-border hover:bg-muted/60";
                return (
                  <td key={d} className="p-0.5">
                    <div
                      className={`h-8 rounded border transition-colors ${cellClass} ${onToggle ? "cursor-pointer" : "cursor-default"}`}
                      onClick={() => onToggle?.(d, h)}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Legend ───────────────────────────────────────────────────────────────────

function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div className="flex gap-4 mb-5 text-xs text-muted-foreground">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-1.5">
          <div className={`w-3 h-3 rounded ${item.color}`} />
          {item.label}
        </div>
      ))}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────

export default function MeetFlow() {
  const [members, setMembers] = useState<Member[]>(INITIAL_MEMBERS);
  const [newName, setNewName] = useState("");
  const [open, setOpen] = useState(false);
  const [viewId, setViewId] = useState("xiao-liang");
  // Group-related state
  const [groups, setGroups] = useState<GroupId[]>([]);
  const [groupInput, setGroupInput] = useState<string>("");
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupMemberPickerOpen, setGroupMemberPickerOpen] = useState(false);
  const [groupEditOpen, setGroupEditOpen] = useState(false);
  const [pendingCreateGroupId, setPendingCreateGroupId] = useState<GroupId | null>(null);
  const [pendingMemberIds, setPendingMemberIds] = useState<string[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<GroupId | "all">("all");
  // Auth-related state
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [registry, setRegistry] = useState<string[]>([]);
  const [loginInput, setLoginInput] = useState<string>("");

  const currentMemberId = useMemo(() => {
    if (members.some((m) => m.id === "me")) return "me";
    return currentUser ? getMemberIdFromUsername(currentUser) : null;
  }, [members, currentUser]);
  const me = currentMemberId ? members.find((m) => m.id === currentMemberId) ?? null : null;
  const others = members.filter((m) => m.id !== currentMemberId);
  const viewing = members.find((m) => m.id === viewId) ?? others[0];

  // Members participating in the intersection calculation based on selected group
  const filteredMembersForCommon = useMemo(() => {
    if (selectedGroup === "all") return members;
    const gd = readGroupFromStorage(selectedGroup);
    if (!gd) return [];
    const set = new Set(gd.memberIds);
    return members.filter((m) => set.has(m.id));
  }, [members, selectedGroup]);

  const commonSlots = DAYS.flatMap((_, d) =>
    HOURS.filter((h) =>
      filteredMembersForCommon.length > 0 &&
      filteredMembersForCommon.every((m) => m.availability.includes(slot(d, h)))
    ).map((h) => slot(d, h))
  );

  function toggleMySlot(day: number, hour: number) {
    if (!currentMemberId) return;
    const s = slot(day, hour);
    setMembers((prev) =>
      prev.map((m) =>
        m.id !== currentMemberId
          ? m
          : {
              ...m,
              availability: m.availability.includes(s)
                ? m.availability.filter((x) => x !== s)
                : [...m.availability, s],
            }
      )
    );
  }

  function addMember() {
    const name = newName.trim();
    if (!name) return;
    const color = COLORS[members.length % COLORS.length];
    const newMember: Member = {
      id: `member-${Date.now()}`,
      name,
      color,
      availability: [],
    };
    setMembers((prev) => [...prev, newMember]);
    setNewName("");
    setOpen(false);
  }

  // ─── Auth: Initialize from storage ──────────────────────────────────────────
  useEffect(() => {
    const storedUsers = readUsersFromStorage();
    setRegistry(storedUsers);
    const storedCurrent = readCurrentUserFromStorage();
    if (storedCurrent && storedCurrent.trim().length > 0) {
      setCurrentUser(storedCurrent.trim());
    }
    // Initialize groups from storage index
    const idx = readGroupsIndexFromStorage();
    setGroups(idx);
  }, []);

  // Ensure logged-in user always exists as a schedulable member.
  useEffect(() => {
    if (!currentUser) return;
    const memberId = getMemberIdFromUsername(currentUser);
    setMembers((prev) => {
      // When seeded demo member "me" exists, treat it as current user and avoid duplicates.
      if (prev.some((m) => m.id === "me")) return prev;
      if (prev.some((m) => m.id === memberId)) return prev;
      return [
        ...prev,
        {
          id: memberId,
          name: currentUser,
          color: COLORS[prev.length % COLORS.length],
          availability: [],
        },
      ];
    });
  }, [currentUser]);

  // One-time seed: amy1..amy5 with weekday-exclusion availabilities
  useEffect(() => {
    try {
      if (typeof window === "undefined") return;
      const FLAG = "meetflow_seed_amy_members_v1";
      if (window.localStorage.getItem(FLAG)) return;
      setMembers((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const additions: Member[] = [];
        const names = ["amy1", "amy2", "amy3", "amy4", "amy5"];
        names.forEach((name, idx) => {
          if (existingIds.has(name)) return;
          additions.push({
            id: name,
            name,
            color: COLORS[(prev.length + additions.length) % COLORS.length],
            availability: buildAvailabilityExcludingDay(idx), // 0..4 exclude Mon..Fri
          });
        });
        if (additions.length === 0) return prev;
        return [...prev, ...additions];
      });
      window.localStorage.setItem(FLAG, "1");
    } catch {
      // ignore for demo
    }
  }, []);

  // ─── Auth: Login flow ───────────────────────────────────────────────────────
  function handleLogin() {
    const username = loginInput.trim();
    if (!username) {
      return; // do nothing for empty input
    }
    const exists = registry.includes(username);
    if (exists) {
      setCurrentUser(username);
      writeCurrentUserToStorage(username);
      return;
    }
    // Unknown account confirmation
    const confirmed = typeof window !== "undefined" ? window.confirm("是否新增帳號？") : false;
    if (confirmed) {
      const nextRegistry = [...registry, username];
      setRegistry(nextRegistry);
      writeUsersToStorage(nextRegistry);
      setCurrentUser(username);
      writeCurrentUserToStorage(username);
    } else {
      // Keep input as-is and remain on login gate
    }
  }

  // ─── Groups: Create/Join by id and snapshot current members ──────────────────
  function handleJoinGroup() {
    const gid = groupInput.trim();
    if (!gid || !currentMemberId) {
      return;
    }
    const existing = readGroupFromStorage(gid);

    // Ask for confirmation depending on whether the group exists
    if (typeof window !== "undefined") {
      if (existing) {
        const idToMember = new Map(members.map((m) => [m.id, m]));
        const existingNames = existing.memberIds
          .map((id) => idToMember.get(id)?.name ?? id)
          .filter((n) => typeof n === "string");
        const list = existingNames.length > 0 ? existingNames.join("、") : "（無）";
        const ok = window.confirm(`是否加入「${gid}」？\n目前成員：${list}`);
        if (!ok) return;
        const next: GroupData = {
          groupId: gid,
          memberIds: Array.from(new Set([...existing.memberIds, currentMemberId])),
        };
        writeGroupToStorage(next);
        const idx = readGroupsIndexFromStorage();
        setGroups(idx);
        setSelectedGroup(gid);
        setGroupInput("");
        setGroupDialogOpen(false);
      } else {
        const ok = window.confirm(`是否新增群組「${gid}」？`);
        if (!ok) return;
        // Step 2 for new group: pick members via checklist dialog.
        setPendingCreateGroupId(gid);
        setPendingMemberIds([currentMemberId]);
        setGroupMemberPickerOpen(true);
        return;
      }
    }
  }

  function togglePendingMember(memberId: string) {
    setPendingMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  }

  function finalizeCreateGroupWithMembers() {
    if (!pendingCreateGroupId) return;
    const memberIds = Array.from(new Set(pendingMemberIds));
    if (memberIds.length === 0) {
      if (typeof window !== "undefined") {
        window.alert("請至少勾選一位成員");
      }
      return;
    }
    writeGroupToStorage({
      groupId: pendingCreateGroupId,
      memberIds,
    });
    const idx = readGroupsIndexFromStorage();
    setGroups(idx);
    setSelectedGroup(pendingCreateGroupId);
    setGroupInput("");
    setPendingCreateGroupId(null);
    setPendingMemberIds([]);
    setGroupMemberPickerOpen(false);
    setGroupDialogOpen(false);
  }

  function handleDeleteCurrentGroup() {
    if (selectedGroup === "all") return;
    if (typeof window !== "undefined") {
      const ok = window.confirm(`是否刪除群組「${selectedGroup}」？`);
      if (!ok) return;
    }
    deleteGroupFromStorage(selectedGroup);
    setGroups(readGroupsIndexFromStorage());
    setSelectedGroup("all");
    setGroupEditOpen(false);
  }

  function handleLeaveCurrentGroup() {
    if (selectedGroup === "all" || !currentMemberId) return;
    if (typeof window !== "undefined") {
      const ok = window.confirm(`是否退出群組「${selectedGroup}」？`);
      if (!ok) return;
    }
    const existing = readGroupFromStorage(selectedGroup);
    if (!existing) {
      setSelectedGroup("all");
      setGroupEditOpen(false);
      return;
    }
    const nextMemberIds = existing.memberIds.filter((id) => id !== currentMemberId);
    if (nextMemberIds.length === 0) {
      deleteGroupFromStorage(selectedGroup);
    } else {
      writeGroupToStorage({ groupId: selectedGroup, memberIds: nextMemberIds });
    }
    setGroups(readGroupsIndexFromStorage());
    setSelectedGroup("all");
    setGroupEditOpen(false);
  }

  // ─── Auth: Logout flow ──────────────────────────────────────────────────────
  function handleLogout() {
    setCurrentUser(null);
    writeCurrentUserToStorage(null);
  }

  // Derive selected group's member names for display
  const selectedGroupMemberNames = useMemo(() => {
    if (selectedGroup === "all") return [];
    const gd = readGroupFromStorage(selectedGroup);
    if (!gd) return [];
    const idToMember = new Map(members.map((m) => [m.id, m]));
    return gd.memberIds
      .map((id) => idToMember.get(id)?.name ?? id)
      .filter((name) => typeof name === "string");
  }, [members, selectedGroup]);

  // Whether to show the main scheduler UI
  const isAuthenticated = useMemo(() => !!currentUser && currentUser.trim().length > 0, [currentUser]);

  return (
    <div className="min-h-screen bg-background">
      {/* ── Header ── */}
      <header className="border-b bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-3">
          <CalendarCheck className="w-5 h-5" />
          <h1 className="text-lg font-semibold tracking-tight">MeetFlow</h1>
          <Badge variant="secondary" className="text-xs font-normal">
            Beta
          </Badge>
          <div className="ml-auto flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <Badge variant="outline" className="text-xs">{currentUser}</Badge>
                <Button size="sm" variant="outline" onClick={handleLogout}>
                  登出
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      {/* ── Main ── */}
      <main className="max-w-4xl mx-auto px-6 py-8">
        {/* ── Login Gate ── */}
        {!isAuthenticated ? (
          <div className="max-w-md mx-auto">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold">登入 MeetFlow</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-sm text-muted-foreground mb-3">
                  請輸入使用者名稱（不得為空白）。若名稱尚未註冊，系統會詢問是否新增。
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="輸入使用者名稱"
                    value={loginInput}
                    onChange={(e) => setLoginInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                    autoFocus
                  />
                  <Button onClick={handleLogin} disabled={!loginInput.trim()}>
                    登入
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* ── Scheduler UI (gated) ── */}
        {isAuthenticated ? (
        <Tabs defaultValue="members">
          <TabsList className="mb-8 h-10">
            <TabsTrigger value="members" className="gap-1.5 text-sm">
              <Users className="w-3.5 h-3.5" />
              成員
            </TabsTrigger>
            <TabsTrigger value="my-schedule" className="gap-1.5 text-sm">
              <User className="w-3.5 h-3.5" />
              我的時間表
            </TabsTrigger>
            <TabsTrigger value="view-member" className="gap-1.5 text-sm">
              <Calendar className="w-3.5 h-3.5" />
              查看成員
            </TabsTrigger>
            <TabsTrigger value="common" className="gap-1.5 text-sm">
              <CalendarCheck className="w-3.5 h-3.5" />
              共同空閒
            </TabsTrigger>
          </TabsList>

          {/* ── Tab 1: Members ── */}
          <TabsContent value="members">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-base font-semibold">成員列表</h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  共 {members.length} 位成員
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Dialog open={open} onOpenChange={setOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="gap-1.5">
                      <Plus className="w-4 h-4" />
                      加入成員
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-xs">
                    <DialogHeader>
                      <DialogTitle>加入新成員</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col gap-3 mt-2">
                      <Input
                        placeholder="輸入成員名稱"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addMember()}
                        autoFocus
                      />
                      <Button onClick={addMember} disabled={!newName.trim()}>
                        確認加入
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
                <Dialog open={groupDialogOpen} onOpenChange={setGroupDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="outline" className="gap-1.5">
                      <Plus className="w-4 h-4" />
                      加入群組
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-xs">
                    <DialogHeader>
                      <DialogTitle>加入或建立群組</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col gap-3 mt-2">
                      <Input
                        placeholder="輸入群組 ID"
                        value={groupInput}
                        onChange={(e) => setGroupInput(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleJoinGroup()}
                        autoFocus
                      />
                      <Button onClick={handleJoinGroup} disabled={!groupInput.trim()}>
                        確認
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
                <Dialog
                  open={groupMemberPickerOpen}
                  onOpenChange={(nextOpen) => {
                    setGroupMemberPickerOpen(nextOpen);
                    if (!nextOpen) {
                      setPendingCreateGroupId(null);
                      setPendingMemberIds([]);
                    }
                  }}
                >
                  <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                      <DialogTitle>
                        選擇要加入「{pendingCreateGroupId ?? ""}」的成員
                      </DialogTitle>
                    </DialogHeader>
                    <div className="mt-2 max-h-72 overflow-y-auto space-y-2">
                      {members.map((m) => (
                        <label
                          key={m.id}
                          className="flex items-center gap-2 rounded border px-3 py-2 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={pendingMemberIds.includes(m.id)}
                            onChange={() => togglePendingMember(m.id)}
                          />
                          <span className="text-sm">{m.name}</span>
                          {m.id === currentMemberId ? (
                            <Badge variant="outline" className="text-xs ml-auto">
                              你
                            </Badge>
                          ) : null}
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <Button
                        variant="outline"
                        onClick={() => {
                          setGroupMemberPickerOpen(false);
                          setPendingCreateGroupId(null);
                          setPendingMemberIds([]);
                        }}
                      >
                        取消
                      </Button>
                      <Button onClick={finalizeCreateGroupWithMembers}>
                        確定
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {members.map((m) => (
                <Card key={m.id}>
                  <CardContent className="p-4 flex items-center gap-3">
                    <Avatar className="w-10 h-10 shrink-0">
                      <AvatarFallback
                        className={`${m.color} text-white text-sm font-semibold`}
                      >
                        {m.name[0]}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.availability.length} 個空閒時段
                      </p>
                    </div>
                    {m.id === currentMemberId && (
                      <Badge variant="outline" className="text-xs shrink-0">
                        你
                      </Badge>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ── Tab 2: My Schedule ── */}
          <TabsContent value="my-schedule">
            <div className="mb-5">
              <h2 className="text-base font-semibold">我的時間表</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                點擊格子來切換你的空閒時段
              </p>
            </div>
            <Card>
              <CardContent className="pt-6">
                <Legend
                  items={[
                    { color: "bg-primary", label: "空閒" },
                    { color: "bg-muted border border-border", label: "忙碌" },
                  ]}
                />
                <ScheduleGrid
                  availability={me?.availability ?? []}
                  onToggle={toggleMySlot}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Tab 3: View Member ── */}
          <TabsContent value="view-member">
            <div className="mb-5">
              <h2 className="text-base font-semibold">查看成員時間表</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                選擇成員來查看他們的空閒時段
              </p>
            </div>

            {others.length === 0 ? (
              <p className="text-muted-foreground text-sm py-12 text-center">
                尚無其他成員，請先在「成員」頁加入
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2 mb-5">
                  {others.map((m) => (
                    <Button
                      key={m.id}
                      variant={viewing?.id === m.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => setViewId(m.id)}
                    >
                      {m.name}
                    </Button>
                  ))}
                </div>

                {viewing && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center gap-2 text-base font-semibold">
                        <Avatar className="w-7 h-7">
                          <AvatarFallback
                            className={`${viewing.color} text-white text-xs font-semibold`}
                          >
                            {viewing.name[0]}
                          </AvatarFallback>
                        </Avatar>
                        {viewing.name} 的時間表
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Legend
                        items={[
                          { color: "bg-primary", label: "空閒" },
                          {
                            color: "bg-muted border border-border",
                            label: "忙碌",
                          },
                        ]}
                      />
                      <ScheduleGrid availability={viewing.availability} />
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </TabsContent>

          {/* ── Tab 4: Common Availability ── */}
          <TabsContent value="common">
            <div className="mb-5">
              <h2 className="text-base font-semibold">共同空閒時間</h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                {selectedGroup === "all"
                  ? `所有 ${members.length} 位成員都空閒的時段`
                  : `群組「${selectedGroup}」的交集空閒時段`}{selectedGroup !== "all" && selectedGroupMemberNames.length > 0
                  ? `（成員：${selectedGroupMemberNames.join("、")}）`
                  : ""}
              </p>
            </div>

            {/* Group filter row */}
            <div className="flex flex-wrap gap-2 mb-4">
              <Button
                size="sm"
                variant={selectedGroup === "all" ? "default" : "outline"}
                onClick={() => setSelectedGroup("all")}
              >
                全部成員
              </Button>
              {groups.map((gid) => (
                <Button
                  key={gid}
                  size="sm"
                  variant={selectedGroup === gid ? "default" : "outline"}
                  onClick={() => setSelectedGroup(gid)}
                >
                  {gid}
                </Button>
              ))}
              <Dialog open={groupEditOpen} onOpenChange={setGroupEditOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" variant="outline" disabled={selectedGroup === "all"}>
                    編輯
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-xs">
                  <DialogHeader>
                    <DialogTitle>編輯群組「{selectedGroup === "all" ? "" : selectedGroup}」</DialogTitle>
                  </DialogHeader>
                  <div className="mt-2 flex flex-col gap-2">
                    <Button
                      variant="destructive"
                      onClick={handleDeleteCurrentGroup}
                      disabled={selectedGroup === "all"}
                    >
                      刪除群組
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleLeaveCurrentGroup}
                      disabled={selectedGroup === "all"}
                    >
                      退出群組
                    </Button>
                    <Button variant="ghost" onClick={() => setGroupEditOpen(false)}>
                      取消
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>

            <Card>
              <CardContent className="pt-6">
                <Legend
                  items={[
                    { color: "bg-emerald-400", label: "共同空閒" },
                    { color: "bg-muted border border-border", label: "非共同" },
                  ]}
                />
                {filteredMembersForCommon.length === 0 ? (
                  <p className="text-center text-muted-foreground py-10 text-sm">
                    目前沒有符合的群組成員，請先在「成員」頁加入，或更換群組。
                  </p>
                ) : commonSlots.length === 0 ? (
                  <p className="text-center text-muted-foreground py-10 text-sm">
                    目前沒有共同空閒時段
                  </p>
                ) : (
                  <ScheduleGrid availability={commonSlots} emerald />
                )}
              </CardContent>
            </Card>

            {filteredMembersForCommon.length > 0 && commonSlots.length > 0 && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {commonSlots.map((s) => {
                  const [d, h] = s.split("-").map(Number);
                  return (
                    <div
                      key={s}
                      className="text-sm px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-200"
                    >
                      {DAYS[d]} {h}:00–{h + 1}:00
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>
        </Tabs>
        ) : null}
      </main>
    </div>
  );
}
