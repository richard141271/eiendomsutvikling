"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  CleanupAuditLog,
  CleanupCategory,
  CleanupCategoryScope,
  CleanupCompany,
  CleanupCost,
  CleanupCostCreateInput,
  CleanupCostEntryKind,
  CleanupPaymentStatus,
  CleanupPersonRegistry,
} from "@/src/modules/rydderen/types";
import {
  CLEANUP_FINANCE_ENTRY_KINDS,
  CLEANUP_PAYMENT_STATUSES,
  formatCleanupFinanceEntryKindLabel,
  formatCleanupPaymentStatusLabel,
  formatCurrency,
  formatDate,
  formatTime,
} from "@/src/modules/rydderen/utils";

const CATEGORY_SCOPE_OPTIONS: Array<{ value: CleanupCategoryScope; label: string }> = [
  { value: "item", label: "Registrering" },
  { value: "documentation", label: "Dokumentasjon" },
  { value: "finance", label: "Prosjektregnskap" },
  { value: "shared", label: "Delt" },
];

function calculateHoursPreview(startTime: string, endTime: string, breakMinutes: string) {
  if (!startTime || !endTime) {
    return null;
  }
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return null;
  }
  const diffHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
  const breakHours = (Number(breakMinutes) || 0) / 60;
  return Math.max(0, Number((diffHours - breakHours).toFixed(2)));
}

export function RydderenSharedRegistersPanel(props: {
  companies: CleanupCompany[];
  people: CleanupPersonRegistry[];
  categories: CleanupCategory[];
  saving?: boolean;
  onCreateCompany: (input: {
    name: string;
    isSupplier?: boolean;
    phone?: string | null;
    email?: string | null;
    comment?: string | null;
  }) => Promise<unknown>;
  onUpdateCompany: (companyId: string, input: {
    name?: string;
    isSupplier?: boolean;
    isActive?: boolean;
    phone?: string | null;
    email?: string | null;
    comment?: string | null;
  }) => Promise<unknown>;
  onCreatePerson: (input: {
    name: string;
    companyId?: string | null;
    role?: string | null;
    phone?: string | null;
    email?: string | null;
    standardHourlyRate?: number | null;
    comment?: string | null;
  }) => Promise<unknown>;
  onUpdatePerson: (personId: string, input: {
    name?: string;
    companyId?: string | null;
    role?: string | null;
    phone?: string | null;
    email?: string | null;
    standardHourlyRate?: number | null;
    isActive?: boolean;
    comment?: string | null;
  }) => Promise<unknown>;
  onCreateCategory: (input: {
    scope: CleanupCategoryScope;
    name: string;
    sortOrder?: number;
  }) => Promise<unknown>;
  onUpdateCategory: (categoryId: string, input: {
    name?: string;
    sortOrder?: number;
    isHidden?: boolean;
    isActive?: boolean;
  }) => Promise<unknown>;
}) {
  const [companyForm, setCompanyForm] = useState({
    name: "",
    isSupplier: true,
    phone: "",
    email: "",
    comment: "",
  });
  const [personForm, setPersonForm] = useState({
    name: "",
    companyId: "",
    role: "",
    phone: "",
    email: "",
    standardHourlyRate: "",
    comment: "",
  });
  const [categoryForm, setCategoryForm] = useState({
    scope: "finance" as CleanupCategoryScope,
    name: "",
  });

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="rounded-[18px] border bg-slate-50 shadow-none">
        <CardHeader>
          <CardTitle>Firmaregister</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2">
            <Input placeholder="Firmanavn" value={companyForm.name} onChange={(event) => setCompanyForm((current) => ({ ...current, name: event.target.value }))} />
            <Input placeholder="Telefon" value={companyForm.phone} onChange={(event) => setCompanyForm((current) => ({ ...current, phone: event.target.value }))} />
            <Input placeholder="E-post" value={companyForm.email} onChange={(event) => setCompanyForm((current) => ({ ...current, email: event.target.value }))} />
            <Textarea placeholder="Kommentar" value={companyForm.comment} onChange={(event) => setCompanyForm((current) => ({ ...current, comment: event.target.value }))} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={companyForm.isSupplier} onChange={(event) => setCompanyForm((current) => ({ ...current, isSupplier: event.target.checked }))} />
              Bruk som leverandør
            </label>
            <Button
              type="button"
              disabled={props.saving || !companyForm.name.trim()}
              onClick={async () => {
                await props.onCreateCompany({
                  name: companyForm.name.trim(),
                  isSupplier: companyForm.isSupplier,
                  phone: companyForm.phone || null,
                  email: companyForm.email || null,
                  comment: companyForm.comment || null,
                });
                setCompanyForm({ name: "", isSupplier: true, phone: "", email: "", comment: "" });
              }}
            >
              Legg til firma
            </Button>
          </div>
          <div className="space-y-2">
            {props.companies.map((company) => (
              <div key={company.id} className="rounded-xl border bg-white p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold">{company.name}</div>
                  {company.isSupplier ? <Badge variant="secondary">Leverandør</Badge> : null}
                </div>
                <div className="mt-1 text-muted-foreground">{company.phone || company.email || "Ingen kontaktinfo"}</div>
                <div className="mt-2 flex gap-2">
                  <Button type="button" variant="outline" className="h-9 rounded-lg px-3" onClick={() => void props.onUpdateCompany(company.id, { isActive: !company.isActive })}>
                    {company.isActive ? "Sett inaktiv" : "Aktiver"}
                  </Button>
                  <Button type="button" variant="outline" className="h-9 rounded-lg px-3" onClick={() => void props.onUpdateCompany(company.id, { isSupplier: !company.isSupplier })}>
                    {company.isSupplier ? "Fjern leverandør" : "Gjør til leverandør"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-[18px] border bg-slate-50 shadow-none">
        <CardHeader>
          <CardTitle>Personregister</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2">
            <Input placeholder="Navn" value={personForm.name} onChange={(event) => setPersonForm((current) => ({ ...current, name: event.target.value }))} />
            <select className="min-h-11 rounded-lg border bg-white px-3 py-2 text-sm" value={personForm.companyId} onChange={(event) => setPersonForm((current) => ({ ...current, companyId: event.target.value }))}>
              <option value="">Velg firma</option>
              {props.companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
            <Input placeholder="Rolle / fag" value={personForm.role} onChange={(event) => setPersonForm((current) => ({ ...current, role: event.target.value }))} />
            <Input placeholder="Telefon" value={personForm.phone} onChange={(event) => setPersonForm((current) => ({ ...current, phone: event.target.value }))} />
            <Input placeholder="E-post" value={personForm.email} onChange={(event) => setPersonForm((current) => ({ ...current, email: event.target.value }))} />
            <Input placeholder="Standard timepris" type="number" inputMode="decimal" value={personForm.standardHourlyRate} onChange={(event) => setPersonForm((current) => ({ ...current, standardHourlyRate: event.target.value }))} />
            <Textarea placeholder="Kommentar" value={personForm.comment} onChange={(event) => setPersonForm((current) => ({ ...current, comment: event.target.value }))} />
            <Button
              type="button"
              disabled={props.saving || !personForm.name.trim()}
              onClick={async () => {
                await props.onCreatePerson({
                  name: personForm.name.trim(),
                  companyId: personForm.companyId || null,
                  role: personForm.role || null,
                  phone: personForm.phone || null,
                  email: personForm.email || null,
                  standardHourlyRate: personForm.standardHourlyRate ? Number(personForm.standardHourlyRate) : null,
                  comment: personForm.comment || null,
                });
                setPersonForm({ name: "", companyId: "", role: "", phone: "", email: "", standardHourlyRate: "", comment: "" });
              }}
            >
              Legg til person
            </Button>
          </div>
          <div className="space-y-2">
            {props.people.map((person) => (
              <div key={person.id} className="rounded-xl border bg-white p-3 text-sm">
                <div className="font-semibold">{person.name}</div>
                <div className="text-muted-foreground">
                  {[person.role, person.companyName, person.standardHourlyRate ? `${formatCurrency(person.standardHourlyRate)}/t` : null].filter(Boolean).join(" • ") || "Ingen detaljer"}
                </div>
                <div className="mt-2">
                  <Button type="button" variant="outline" className="h-9 rounded-lg px-3" onClick={() => void props.onUpdatePerson(person.id, { isActive: !person.isActive })}>
                    {person.isActive ? "Sett inaktiv" : "Aktiver"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-[18px] border bg-slate-50 shadow-none">
        <CardHeader>
          <CardTitle>Kategorier</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2">
            <select className="min-h-11 rounded-lg border bg-white px-3 py-2 text-sm" value={categoryForm.scope} onChange={(event) => setCategoryForm((current) => ({ ...current, scope: event.target.value as CleanupCategoryScope }))}>
              {CATEGORY_SCOPE_OPTIONS.map((scope) => (
                <option key={scope.value} value={scope.value}>
                  {scope.label}
                </option>
              ))}
            </select>
            <Input placeholder="Ny kategori" value={categoryForm.name} onChange={(event) => setCategoryForm((current) => ({ ...current, name: event.target.value }))} />
            <Button
              type="button"
              disabled={props.saving || !categoryForm.name.trim()}
              onClick={async () => {
                await props.onCreateCategory({
                  scope: categoryForm.scope,
                  name: categoryForm.name.trim(),
                });
                setCategoryForm((current) => ({ ...current, name: "" }));
              }}
            >
              Legg til kategori
            </Button>
          </div>
          <div className="space-y-2">
            {props.categories.map((category) => (
              <div key={category.id} className="rounded-xl border bg-white p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold">{category.name}</div>
                    <div className="text-muted-foreground">
                      {CATEGORY_SCOPE_OPTIONS.find((scope) => scope.value === category.scope)?.label || category.scope} • Sortering {category.sortOrder}
                    </div>
                  </div>
                  {category.isHidden ? <Badge variant="outline">Skjult</Badge> : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="h-9 rounded-lg px-3" onClick={() => void props.onUpdateCategory(category.id, { sortOrder: category.sortOrder + 1 })}>
                    Flytt ned
                  </Button>
                  <Button type="button" variant="outline" className="h-9 rounded-lg px-3" onClick={() => void props.onUpdateCategory(category.id, { sortOrder: Math.max(0, category.sortOrder - 1) })}>
                    Flytt opp
                  </Button>
                  <Button type="button" variant="outline" className="h-9 rounded-lg px-3" onClick={() => void props.onUpdateCategory(category.id, { isHidden: !category.isHidden })}>
                    {category.isHidden ? "Vis" : "Skjul"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function RydderenProjectAccountingPanel(props: {
  costs: CleanupCost[];
  people: CleanupPersonRegistry[];
  companies: CleanupCompany[];
  categories: CleanupCategory[];
  saving?: boolean;
  onCreateCost: (input: CleanupCostCreateInput) => Promise<unknown>;
}) {
  const [entryKind, setEntryKind] = useState<CleanupCostEntryKind>("work");
  const [personId, setPersonId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [incurredAt, setIncurredAt] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<CleanupPaymentStatus>("ikke_betalt");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [hourlyRate, setHourlyRate] = useState("");
  const hoursPreview = useMemo(() => calculateHoursPreview(startTime, endTime, breakMinutes), [startTime, endTime, breakMinutes]);
  const financeCategories = useMemo(() => props.categories.filter((category) => category.scope === "finance" && !category.isHidden), [props.categories]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Card className="rounded-[18px] border bg-slate-50 shadow-none">
        <CardHeader>
          <CardTitle>Ny regnskapslinje</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-2">
            <Label>Type</Label>
            <select className="min-h-11 rounded-lg border bg-white px-3 py-2 text-sm" value={entryKind} onChange={(event) => setEntryKind(event.target.value as CleanupCostEntryKind)}>
              {CLEANUP_FINANCE_ENTRY_KINDS.map((kind) => (
                <option key={kind.value} value={kind.value}>
                  {kind.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label>Person</Label>
            <select className="min-h-11 rounded-lg border bg-white px-3 py-2 text-sm" value={personId} onChange={(event) => setPersonId(event.target.value)}>
              <option value="">Velg person</option>
              {props.people.filter((person) => person.isActive).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label>Firma / leverandør</Label>
            <select className="min-h-11 rounded-lg border bg-white px-3 py-2 text-sm" value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
              <option value="">Velg firma</option>
              {props.companies.filter((company) => company.isActive).map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label>Kategori</Label>
            <select className="min-h-11 rounded-lg border bg-white px-3 py-2 text-sm" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">Velg kategori</option>
              {financeCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <Input type="number" inputMode="decimal" placeholder="Beløp" value={amount} onChange={(event) => setAmount(event.target.value)} />
          <Input type="datetime-local" value={incurredAt} onChange={(event) => setIncurredAt(event.target.value)} />
          <Textarea placeholder="Kommentar" value={description} onChange={(event) => setDescription(event.target.value)} />
          {entryKind === "work" ? (
            <>
              <Input type="datetime-local" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
              <Input type="datetime-local" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
              <Input type="number" inputMode="numeric" placeholder="Pause i minutter" value={breakMinutes} onChange={(event) => setBreakMinutes(event.target.value)} />
              <Input type="number" inputMode="decimal" placeholder="Timepris" value={hourlyRate} onChange={(event) => setHourlyRate(event.target.value)} />
              <div className="rounded-lg bg-white px-3 py-2 text-sm text-muted-foreground">Timer beregnet automatisk: {hoursPreview ?? "-"}</div>
            </>
          ) : null}
          {entryKind === "work" || entryKind === "payment" ? (
            <select className="min-h-11 rounded-lg border bg-white px-3 py-2 text-sm" value={status} onChange={(event) => setStatus(event.target.value as CleanupPaymentStatus)}>
              {CLEANUP_PAYMENT_STATUSES.map((entry) => (
                <option key={entry.value} value={entry.value}>
                  {entry.label}
                </option>
              ))}
            </select>
          ) : null}
          <Button
            type="button"
            disabled={props.saving || !amount}
            onClick={async () => {
              await props.onCreateCost({
                entryKind,
                costType:
                  entryKind === "material"
                    ? "annet"
                    : entryKind === "expense"
                      ? "transport"
                      : entryKind === "payment"
                        ? "arbeid"
                        : "arbeid",
                amount: Number(amount),
                description: description || null,
                personId: personId || null,
                companyId: companyId || null,
                categoryId: categoryId || null,
                incurredAt: incurredAt ? new Date(incurredAt).toISOString() : undefined,
                status: entryKind === "work" || entryKind === "payment" ? status : null,
                startTime: startTime ? new Date(startTime).toISOString() : null,
                endTime: endTime ? new Date(endTime).toISOString() : null,
                breakMinutes: breakMinutes ? Number(breakMinutes) : 0,
                hourlyRate: hourlyRate ? Number(hourlyRate) : null,
              });
              setAmount("");
              setDescription("");
              setIncurredAt("");
              setStartTime("");
              setEndTime("");
              setBreakMinutes("0");
              setHourlyRate("");
            }}
          >
            Lagre regnskapslinje
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-[18px] border bg-slate-50 shadow-none">
        <CardHeader>
          <CardTitle>Prosjektregnskap</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {props.costs.length ? (
            props.costs.map((cost) => (
              <div key={cost.id} className="rounded-xl border bg-white p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">{formatCleanupFinanceEntryKindLabel(cost.entryKind)}</div>
                    <div className="text-sm text-muted-foreground">
                      {[cost.personName, cost.companyName, cost.categoryName].filter(Boolean).join(" • ") || "Ingen koblinger"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{formatCurrency(cost.amount)}</div>
                    <div className="text-sm text-muted-foreground">{formatDate(cost.incurredAt)} {formatTime(cost.incurredAt)}</div>
                  </div>
                </div>
                {cost.status ? <div className="mt-2 text-sm text-muted-foreground">Status: {formatCleanupPaymentStatusLabel(cost.status)}</div> : null}
                {cost.hoursWorked !== null ? <div className="mt-1 text-sm text-muted-foreground">Timer: {cost.hoursWorked}</div> : null}
                {cost.description ? <div className="mt-2 text-sm">{cost.description}</div> : null}
              </div>
            ))
          ) : (
            <div className="rounded-xl border bg-white p-4 text-sm text-muted-foreground">Ingen regnskapslinjer ennå.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function RydderenAuditLogPanel(props: { logs: CleanupAuditLog[] }) {
  return (
    <Card className="rounded-[18px] border bg-slate-50 shadow-none">
      <CardHeader>
        <CardTitle>Historikk</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {props.logs.length ? (
          props.logs.map((log) => (
            <div key={log.id} className="rounded-xl border bg-white p-3 text-sm">
              <div className="font-semibold">{log.details || `${log.entityType} ${log.action}`}</div>
              <div className="text-muted-foreground">
                {formatDate(log.createdAt)} {formatTime(log.createdAt)} • {log.action}
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-xl border bg-white p-4 text-sm text-muted-foreground">Ingen historikk ennå.</div>
        )}
      </CardContent>
    </Card>
  );
}
