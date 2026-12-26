import {
  ChevronDownIcon,
  ChevronRightIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { cn } from "~/lib/utils";
import {
  groupState,
  SKILL_GROUPS,
  useBuiltinSkills,
  type BuiltinSkill,
  type CustomSkillInput,
  type SkillGroup,
  type SkillOverrides,
  type SkillTarget,
} from "./skills";

function CustomSkillForm(props: {
  readonly initial?: CustomSkillInput;
  readonly submitLabel: string;
  readonly onCancel: () => void;
  readonly onSave: (input: CustomSkillInput) => void;
}) {
  const [name, setName] = useState(props.initial?.name ?? "");
  const [summary, setSummary] = useState(props.initial?.summary ?? "");
  const [target, setTarget] = useState<SkillTarget>(props.initial?.target ?? "build");
  const [content, setContent] = useState(props.initial?.content ?? "");
  const canSave = name.trim() !== "" && content.trim() !== "";
  return (
    <form
      className="mt-3 flex flex-col gap-2 rounded-xl border border-border bg-card p-3 text-card-foreground"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSave) return;
        props.onSave({ name, summary, target, content });
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">
          {props.initial ? "Edit custom skill" : "New custom skill"}
        </h3>
        <ToggleGroup
          aria-label="When this skill applies"
          size="xs"
          value={[target]}
          onValueChange={([value]) => {
            if (value === "build" || value === "roblox") setTarget(value);
          }}
        >
          <ToggleGroupItem value="build">Builds</ToggleGroupItem>
          <ToggleGroupItem value="roblox">Roblox Studio</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <input
        type="text"
        value={name}
        maxLength={60}
        placeholder="Skill name (e.g., My Roblox Game Style)"
        aria-label="Skill name"
        className="h-8 rounded-md border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onChange={(event) => setName(event.target.value)}
      />
      <input
        type="text"
        value={summary}
        maxLength={160}
        placeholder="Short summary (optional)"
        aria-label="Short summary"
        className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onChange={(event) => setSummary(event.target.value)}
      />
      <textarea
        rows={5}
        value={content}
        placeholder="Write rules for your agent in markdown (e.g., palette hex codes, stud proportions, bevel sizes, naming conventions)..."
        aria-label="Skill instructions"
        className="resize-y rounded-md border border-input bg-background p-2.5 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onChange={(event) => setContent(event.target.value)}
      />
      <div className="flex justify-end gap-1.5">
        <Button type="button" variant="ghost" size="xs" onClick={props.onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="xs" disabled={!canSave}>
          {props.submitLabel}
        </Button>
      </div>
    </form>
  );
}

function SkillRow(props: {
  readonly skill: BuiltinSkill;
  readonly enabled: boolean;
  readonly onToggle: () => void;
  readonly onEdit?: () => void;
  readonly onDelete?: () => void;
}) {
  const { skill, enabled } = props;
  const [expanded, setExpanded] = useState(false);
  return (
    <li className="border-t border-border/60 px-3 py-2.5 first:border-t-0">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn("text-sm font-medium", !enabled && "text-muted-foreground")}>
              {skill.name}
            </span>
            <span className="rounded-sm bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
              {skill.target === "roblox" ? "Roblox Studio" : "Builds"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{skill.summary}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-2xs text-muted-foreground/80">
            <span>{skill.custom ? "Custom · Local" : `${skill.source} · MIT`}</span>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
              className="inline-flex cursor-pointer items-center gap-0.5 text-muted-foreground hover:text-foreground focus-visible:underline focus-visible:outline-none"
            >
              {expanded ? (
                <ChevronDownIcon className="size-3" />
              ) : (
                <ChevronRightIcon className="size-3" />
              )}
              {expanded ? "Hide rules" : "View rules"}
            </button>
            {props.onEdit ? (
              <button
                type="button"
                onClick={props.onEdit}
                className="inline-flex cursor-pointer items-center gap-0.5 text-muted-foreground hover:text-foreground focus-visible:underline focus-visible:outline-none"
              >
                <PencilIcon className="size-2.5" />
                Edit
              </button>
            ) : null}
            {props.onDelete ? (
              <button
                type="button"
                onClick={props.onDelete}
                className="inline-flex cursor-pointer items-center gap-0.5 text-muted-foreground hover:text-destructive-foreground focus-visible:underline focus-visible:outline-none"
              >
                <Trash2Icon className="size-2.5" />
                Delete
              </button>
            ) : null}
          </div>
        </div>
        <Switch
          size="sm"
          checked={enabled}
          aria-label={`Toggle ${skill.name}`}
          onCheckedChange={props.onToggle}
        />
      </div>
      {expanded ? (
        <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-border/70 bg-muted/40 p-2.5 font-mono text-2xs leading-relaxed whitespace-pre-wrap text-foreground/90">
          {skill.content.trim()}
        </pre>
      ) : null}
    </li>
  );
}

function PresetGroupCard(props: {
  readonly group: SkillGroup;
  readonly catalog: ReadonlyArray<BuiltinSkill>;
  readonly query: string;
  readonly overrides: SkillOverrides;
  readonly isEnabled: (id: string) => boolean;
  readonly onToggleSkill: (id: string) => void;
  readonly onToggleGroup: (enabled: boolean) => void;
  readonly onEditSkill?: (skill: BuiltinSkill) => void;
  readonly onDeleteSkill?: (id: string) => void;
}) {
  const { group, overrides, catalog, query } = props;
  const state = groupState(overrides, group.id, catalog);
  const [open, setOpen] = useState(!state.defaultOff || state.enabledCount > 0);
  if (state.totalCount === 0) return null;
  const needle = query.trim().toLowerCase();
  const visibleItems = needle
    ? state.items.filter((skill) =>
        `${skill.name} ${skill.summary} ${skill.source} ${group.label}`
          .toLowerCase()
          .includes(needle),
      )
    : state.items;
  if (needle && visibleItems.length === 0) return null;
  const expanded = needle !== "" || open;
  return (
    <section
      aria-label={`${group.label} skills`}
      className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <div className="flex items-start gap-3 bg-muted/30 px-3 py-2.5">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setOpen((current) => !current)}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-1.5 text-start outline-none focus-visible:underline"
        >
          {expanded ? (
            <ChevronDownIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRightIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-medium">{group.label}</h3>
              <span className="font-mono text-2xs text-muted-foreground tabular-nums">
                {state.enabledCount}/{state.totalCount}
              </span>
              {state.defaultOff ? (
                <span className="rounded-sm bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
                  Off by default
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">{group.summary}</p>
          </div>
        </button>
        <Switch
          checked={state.allOn}
          mixed={state.mixed}
          aria-label={`Toggle all ${group.label} skills`}
          onCheckedChange={(checked) => props.onToggleGroup(checked)}
        />
      </div>
      {expanded ? (
        <ul>
          {visibleItems.map((skill) => (
            <SkillRow
              key={skill.id}
              skill={skill}
              enabled={props.isEnabled(skill.id)}
              onToggle={() => props.onToggleSkill(skill.id)}
              {...(skill.custom && props.onEditSkill
                ? { onEdit: () => props.onEditSkill?.(skill) }
                : {})}
              {...(skill.custom && props.onDeleteSkill
                ? { onDelete: () => props.onDeleteSkill?.(skill.id) }
                : {})}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function SkillsTab() {
  const skills = useBuiltinSkills();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<BuiltinSkill | null>(null);
  const [query, setQuery] = useState("");
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            3D skills{" "}
            <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
              {skills.enabledCount}/{skills.totalCount} on
            </span>
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <ShieldCheckIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <span>Audited local playbooks bundled inside T3 Code, with no external installers</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="outline"
            size="xs"
            onClick={() => {
              setEditing(null);
              setCreating((open) => !open);
            }}
          >
            <PlusIcon />
            New skill
          </Button>
          <Button
            variant="outline"
            size="xs"
            disabled={skills.enabledCount === skills.totalCount}
            onClick={skills.enableAll}
          >
            All on
          </Button>
          <Button
            variant="outline"
            size="xs"
            disabled={skills.enabledCount === 0}
            onClick={skills.disableAll}
          >
            All off
          </Button>
        </div>
      </div>

      <label className="relative mt-2.5 block">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          placeholder="Search 30+ skills (e.g., voxel, vehicle, ugc, rigging)..."
          aria-label="Search skills"
          className="h-8 w-full rounded-lg border border-input bg-background ps-8 pe-2.5 text-xs text-foreground outline-none placeholder:text-placeholder focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      {creating ? (
        <CustomSkillForm
          submitLabel="Add skill"
          onCancel={() => setCreating(false)}
          onSave={(input) => {
            skills.addCustom(input);
            setCreating(false);
          }}
        />
      ) : null}

      {editing ? (
        <CustomSkillForm
          key={editing.id}
          initial={{
            name: editing.name,
            summary: editing.summary,
            target: editing.target,
            content: editing.content,
          }}
          submitLabel="Save changes"
          onCancel={() => setEditing(null)}
          onSave={(input) => {
            skills.updateCustom(editing.id, input);
            setEditing(null);
          }}
        />
      ) : null}

      <div className="mt-3 flex flex-col gap-3">
        {SKILL_GROUPS.map((group) => (
          <PresetGroupCard
            key={group.id}
            group={group}
            catalog={skills.catalog}
            query={query}
            overrides={skills.overrides}
            isEnabled={skills.isEnabled}
            onToggleSkill={skills.toggle}
            onToggleGroup={(enabled) => skills.setGroupEnabled(group.id, enabled)}
            onEditSkill={(skill) => {
              setCreating(false);
              setEditing(skill);
            }}
            onDeleteSkill={(id) => {
              if (editing?.id === id) setEditing(null);
              skills.deleteCustom(id);
            }}
          />
        ))}
      </div>
    </div>
  );
}
