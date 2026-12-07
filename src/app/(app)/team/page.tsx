"use client";

import * as React from "react";
import { tr } from "@/lib/i18n";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Key,
  Link2,
  MoreHorizontal,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonTable } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn, formatDateTime, formatRelative, MODULE_LABELS, ROLE_LABELS } from "@/lib/utils";
import type { AccessModule, Role, UserDto, UserStatus } from "@/lib/types";

type TeamUser = UserDto & { access: Record<AccessModule, { view: boolean; manage: boolean }> };

interface InviteRow {
  id: string;
  login: string;
  email: string | null;
  role: Role;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  createdBy: string | null;
}

const MODULES: AccessModule[] = ["projects", "boards", "monitoring", "wiki", "team", "activity", "settings"];

const ROLE_VARIANTS: Record<Role, "accent" | "info" | "warning" | "neutral"> = {
  super_admin: "accent",
  admin: "info",
  manager: "warning",
  employee: "neutral",
};

export default function TeamPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const teamApi = useApi<{ users: TeamUser[] }>("/api/team");
  const invitesApi = useApi<{ invites: InviteRow[] }>("/api/team/invites");
  const meApi = useApi<{ user: UserDto }>("/api/auth/me");

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [inviteForm, setInviteForm] = React.useState({ login: "", email: "", role: "employee" as Role, expiresInDays: 7 });
  const [inviteSaving, setInviteSaving] = React.useState(false);
  const [inviteLink, setInviteLink] = React.useState<string | null>(null);

  const [permUser, setPermUser] = React.useState<TeamUser | null>(null);
  const [permDraft, setPermDraft] = React.useState<Record<AccessModule, { view: boolean; manage: boolean }>>({} as never);
  const [permSaving, setPermSaving] = React.useState(false);

  const [deleting, setDeleting] = React.useState<TeamUser | null>(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [revokingInvite, setRevokingInvite] = React.useState<InviteRow | null>(null);

  React.useEffect(() => {
    if (searchParams.get("invite") === "1") setInviteOpen(true);
  }, [searchParams]);

  const me = meApi.data?.user;
  const canManage = me?.role === "super_admin" || me?.role === "admin";

  async function createInvite() {
    if (!inviteForm.login.trim()) {
      toast.warning(tr("a.b494ce6092"));
      return;
    }
    setInviteSaving(true);
    try {
      const res = await api.post<{ link: string; invite: { login: string } }>("/api/team/invites", {
        login: inviteForm.login.trim(),
        email: inviteForm.email.trim() || "",
        role: inviteForm.role,
        expiresInDays: inviteForm.expiresInDays,
      });
      setInviteLink(res.link);
      toast.success(tr("a.057ba3bfd3"), tr("a.f6b6b50d44"));
      void invitesApi.refetch();
    } catch (err) {
      toast.error("Could not create the invitation", err instanceof Error ? err.message : undefined);
    } finally {
      setInviteSaving(false);
    }
  }

  async function changeRole(user: TeamUser, role: Role) {
    try {
      await api.patch(`/api/team/${user.id}`, { role });
      toast.success(tr("a.93589b95d2"));
      void teamApi.refetch();
    } catch (err) {
      toast.error("Could not update the role", err instanceof Error ? err.message : undefined);
    }
  }

  async function toggleStatus(user: TeamUser) {
    const next: UserStatus = user.status === "blocked" ? "active" : "blocked";
    try {
      await api.patch(`/api/team/${user.id}`, { status: next });
      toast.success(next === "blocked" ? tr("a.0a69b6ed4d") : tr("a.1d710cddfe"));
      void teamApi.refetch();
    } catch (err) {
      toast.error("Could not update the status", err instanceof Error ? err.message : undefined);
    }
  }

  function openPermissions(user: TeamUser) {
    setPermUser(user);
    setPermDraft(JSON.parse(JSON.stringify(user.access)));
  }

  async function savePermissions() {
    if (!permUser) return;
    setPermSaving(true);
    try {
      await api.patch(`/api/team/${permUser.id}`, { access: permDraft });
      toast.success(tr("a.824e073632"));
      setPermUser(null);
      void teamApi.refetch();
    } catch (err) {
      toast.error("Could not update permissions", err instanceof Error ? err.message : undefined);
    } finally {
      setPermSaving(false);
    }
  }

  async function deleteUser() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/api/team/${deleting.id}`);
      toast.success(tr("a.adf6fd1d6a"));
      setDeleting(null);
      void teamApi.refetch();
    } catch (err) {
      toast.error("Could not delete the user", err instanceof Error ? err.message : undefined);
    } finally {
      setDeleteLoading(false);
    }
  }

  async function revokeInvite() {
    if (!revokingInvite) return;
    try {
      await api.delete(`/api/team/invites/${revokingInvite.id}`);
      toast.success(tr("a.768bd3e223"));
      setRevokingInvite(null);
      void invitesApi.refetch();
    } catch (err) {
      toast.error("Could not revoke the invitation", err instanceof Error ? err.message : undefined);
    }
  }

  function copyLink(link: string) {
    void navigator.clipboard.writeText(link).then(() => toast.success(tr("a.aa89bd34dd")));
  }

  return (
    <>
      <PageHeader
        title="Team"
        description={tr("a.e19284f1e3")}
        actions={
          canManage ? (
            <Button onClick={() => { setInviteLink(null); setInviteForm({ login: "", email: "", role: "employee", expiresInDays: 7 }); setInviteOpen(true); }}>
              <UserPlus />{tr("a.c2031ef60f")}</Button>
          ) : undefined
        }
      />

      <Tabs defaultValue="members">
        <TabsList className="mb-5">
          <TabsTrigger value="members"><Users className="size-3.5" />{tr("a.ef53538ae4")}</TabsTrigger>
          {canManage && (
            <TabsTrigger value="invites"><Link2 className="size-3.5" />{tr("a.1e04092a6e")}</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="members">
          {teamApi.loading && !teamApi.data ? (
            <SkeletonTable rows={5} />
          ) : (
            <div className="card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tr("a.8f9bfe9d13")}</TableHead>
                    <TableHead>{tr("a.bbbabdbe1b")}</TableHead>
                    <TableHead>{tr("a.ec53a8c4f0")}</TableHead>
                    <TableHead>{tr("a.a235efe845")}</TableHead>
                    <TableHead>{tr("a.6205cf9436")}</TableHead>
                    {canManage && <TableHead className="w-12" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(teamApi.data?.users ?? []).map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar name={u.name} src={u.avatarPath} className="size-8" />
                          <div className="min-w-0">
                            <p className="truncate text-[0.8125rem] font-medium text-text">{u.name}</p>
                            <p className="truncate text-[0.6875rem] text-text-tertiary">@{u.login}{u.email ? ` · ${u.email}` : ""}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {canManage && u.id !== me?.id ? (
                          <Select value={u.role} onValueChange={(v) => void changeRole(u, v as Role)}>
                            <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {me?.role === "super_admin" && <SelectItem value="super_admin">{tr("a.dbf36ff3e3")}</SelectItem>}
                              <SelectItem value="admin">Admin</SelectItem>
                              <SelectItem value="manager">{tr("a.ae94be3cd5")}</SelectItem>
                              <SelectItem value="employee">Employee</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant={ROLE_VARIANTS[u.role]}>{ROLE_LABELS[u.role]}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.status === "active" ? "success" : u.status === "blocked" ? "danger" : "warning"}>
                          {u.status === "active" ? "Active" : u.status === "blocked" ? "Blocked" : "Invited"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-text-secondary">{u.lastLoginAt ? formatRelative(u.lastLoginAt) : "Never"}</TableCell>
                      <TableCell className="text-text-secondary">{formatDateTime(u.createdAt)}</TableCell>
                      {canManage && (
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button className="rounded-md p-1 text-text-tertiary hover:bg-surface-2 hover:text-text">
                                <MoreHorizontal className="size-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openPermissions(u)}>
                                <ShieldCheck className="size-3.5" /> Module permissions
                              </DropdownMenuItem>
                              {u.id !== me?.id && (
                                <>
                                  <DropdownMenuItem onClick={() => void toggleStatus(u)}>
                                    <X className="size-3.5" /> {u.status === "blocked" ? "Unblock" : "Block"}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem destructive onClick={() => setDeleting(u)}>
                                    <Trash2 className="size-3.5" />{tr("a.2c8df5d270")}</DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {canManage && (
          <TabsContent value="invites">
            {(invitesApi.data?.invites ?? []).length === 0 ? (
              <EmptyState
                icon={Link2}
                title={tr("a.9a938fd9a3")}
                description={tr("a.b392dce348")}
                action={<Button onClick={() => { setInviteLink(null); setInviteOpen(true); }}><UserPlus />{tr("a.1ff6f672ec")}</Button>}
              />
            ) : (
              <div className="card overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{tr("a.99dea78007")}</TableHead>
                      <TableHead>{tr("a.bbbabdbe1b")}</TableHead>
                      <TableHead>{tr("a.ec53a8c4f0")}</TableHead>
                      <TableHead>{tr("a.cfc36842a0")}</TableHead>
                      <TableHead>{tr("a.c8e6a7ed14")}</TableHead>
                      <TableHead className="w-12" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(invitesApi.data?.invites ?? []).map((inv) => {
                      const status = inv.acceptedAt ? "accepted" : inv.revokedAt ? "revoked" : new Date(inv.expiresAt) < new Date() ? "expired" : "pending";
                      return (
                        <TableRow key={inv.id}>
                          <TableCell>
                            <p className="text-[0.8125rem] font-medium text-text">{inv.login}</p>
                            {inv.email && <p className="text-[0.6875rem] text-text-tertiary">{inv.email}</p>}
                          </TableCell>
                          <TableCell><Badge variant={ROLE_VARIANTS[inv.role]}>{ROLE_LABELS[inv.role]}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={status === "accepted" ? "success" : status === "pending" ? "warning" : "neutral"}>
                              {status[0].toUpperCase() + status.slice(1)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-text-secondary">{formatDateTime(inv.expiresAt)}</TableCell>
                          <TableCell className="text-text-secondary">{inv.createdBy ?? "—"}</TableCell>
                          <TableCell>
                            {status === "pending" && (
                              <button
                                onClick={() => setRevokingInvite(inv)}
                                className="rounded-md p-1 text-text-tertiary hover:bg-danger-soft hover:text-danger"
                                title={tr("a.0b9d258c36")}
                              >
                                <Trash2 className="size-4" />
                              </button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Invite dialog */}
      <Dialog open={inviteOpen} onOpenChange={(v) => { setInviteOpen(v); if (!v) router.replace("/team"); }}>
        <DialogContent title={tr("a.c2031ef60f")} description={tr("a.7de17481cf")}>
          <DialogBody className="flex flex-col gap-4">
            {inviteLink ? (
              <div className="flex flex-col gap-3">
                <div className="rounded-[10px] border border-success/40 bg-success-soft p-4">
                  <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-success">
                    <Check className="size-4" />{tr("a.057ba3bfd3")}</p>
                  <p className="mt-1 text-[0.75rem] text-text-secondary">
                    Send this link to your teammate. It expires in {inviteForm.expiresInDays} day(s) and can be used once.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Input readOnly value={inviteLink} className="font-mono text-xs" />
                  <Button variant="secondary" onClick={() => copyLink(inviteLink)}><Copy />{tr("a.5fb63579fc")}</Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[0.8125rem] font-medium">{tr("a.99dea78007")}</label>
                  <Input value={inviteForm.login} onChange={(e) => setInviteForm((f) => ({ ...f, login: e.target.value }))} placeholder={tr("a.57f367c008")} autoFocus />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[0.8125rem] font-medium">{tr("a.ea59571937")}</label>
                  <Input type="email" value={inviteForm.email} onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))} placeholder="john@company.com" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[0.8125rem] font-medium">{tr("a.bbbabdbe1b")}</label>
                    <Select value={inviteForm.role} onValueChange={(v) => setInviteForm((f) => ({ ...f, role: v as Role }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="employee">Employee</SelectItem>
                        <SelectItem value="manager">{tr("a.ae94be3cd5")}</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[0.8125rem] font-medium">{tr("a.1a636417d9")}</label>
                    <Select value={String(inviteForm.expiresInDays)} onValueChange={(v) => setInviteForm((f) => ({ ...f, expiresInDays: Number(v) }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">{tr("a.e3b481d529")}</SelectItem>
                        <SelectItem value="3">{tr("a.45fe0d3293")}</SelectItem>
                        <SelectItem value="7">{tr("a.cb8f14fd3a")}</SelectItem>
                        <SelectItem value="14">{tr("a.0e92d2ae86")}</SelectItem>
                        <SelectItem value="30">{tr("a.947d8520f0")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </>
            )}
          </DialogBody>
          <DialogFooter>
            {inviteLink ? (
              <Button onClick={() => setInviteOpen(false)}>{tr("a.f92965e2c8")}</Button>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setInviteOpen(false)} disabled={inviteSaving}>{tr("a.ea4788705e")}</Button>
                <Button onClick={() => void createInvite()} loading={inviteSaving}><Link2 />{tr("a.8b632c0ae0")}</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Permissions dialog */}
      <Dialog open={!!permUser} onOpenChange={(v) => !v && setPermUser(null)}>
        <DialogContent
          title={`Module permissions — ${permUser?.name ?? ""}`}
          description="Fine-tune which modules this user can view and manage."
        >
          <DialogBody className="flex flex-col gap-2">
            <div className="grid grid-cols-[1fr_70px_70px] items-center gap-2 px-1 pb-2 text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">
              <span>{tr("a.e55f75a293")}</span>
              <span className="text-center">{tr("a.4351cfebe4")}</span>
              <span className="text-center">{tr("a.34e34c43ec")}</span>
            </div>
            {MODULES.map((m) => (
              <div key={m} className="grid grid-cols-[1fr_70px_70px] items-center gap-2 rounded-[9px] border border-border px-3 py-2.5">
                <span className="text-[0.8125rem] text-text">{MODULE_LABELS[m]}</span>
                <div className="flex justify-center">
                  <Switch
                    checked={permDraft[m]?.view ?? false}
                    onCheckedChange={(v) =>
                      setPermDraft((d) => ({ ...d, [m]: { view: v, manage: v ? d[m]?.manage ?? false : false } }))
                    }
                  />
                </div>
                <div className="flex justify-center">
                  <Switch
                    checked={permDraft[m]?.manage ?? false}
                    disabled={!(permDraft[m]?.view ?? false)}
                    onCheckedChange={(v) =>
                      setPermDraft((d) => ({ ...d, [m]: { view: d[m]?.view ?? false, manage: v } }))
                    }
                  />
                </div>
              </div>
            ))}
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setPermUser(null)} disabled={permSaving}>{tr("a.ea4788705e")}</Button>
            <Button onClick={() => void savePermissions()} loading={permSaving}>{tr("a.8f61851201")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title={`Delete user "${deleting?.login}"?`}
        description={tr("a.0a453d8598")}
        confirmLabel={tr("a.2c8df5d270")}
        destructive
        loading={deleteLoading}
        onConfirm={deleteUser}
      />

      <ConfirmDialog
        open={!!revokingInvite}
        onOpenChange={(v) => !v && setRevokingInvite(null)}
        title={tr("a.515e7e7a1f")}
        description={`The invite link for "${revokingInvite?.login}" will stop working immediately.`}
        confirmLabel={tr("a.7930cb35c4")}
        destructive
        onConfirm={revokeInvite}
      />
    </>
  );
}
