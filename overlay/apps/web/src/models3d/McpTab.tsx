import type { AgentMcpServer, EnvironmentId, McpServerConfig } from "@t3tools/contracts";
import { isAgentMcpServerOff } from "@t3tools/shared/agentTools";
import { useMessages } from "gt-react";
import { CheckCircle2Icon, PencilIcon, PlugIcon, PlusIcon, RefreshCwIcon } from "lucide-react";

import { useMcpServerDialog } from "~/components/settings/McpServerDialog";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { Switch } from "~/components/ui/switch";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { cn } from "~/lib/utils";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import {
  matchServersForPreset,
  MCP_GROUPS,
  MCP_PRESETS,
  useMcpPresets,
  type McpPreset,
} from "./mcp";

function PresetRow(props: {
  readonly preset: McpPreset;
  readonly enabled: boolean;
  readonly matched: ReadonlyArray<{
    readonly name: string;
    readonly source: "t3" | "agent";
    readonly active: boolean;
    readonly config?: McpServerConfig;
    readonly agentServer?: AgentMcpServer;
  }>;
  readonly onToggle: () => void;
  readonly onAdd: () => void;
  readonly onEdit: (name: string, config: McpServerConfig) => void;
  readonly onImport: (server: AgentMcpServer, name: string) => void;
}) {
  const { preset, enabled, matched } = props;
  const activeMatches = matched.filter((entry) => entry.active);
  const firstT3 = matched.find((entry) => entry.source === "t3" && entry.config);
  const firstAgent = matched.find((entry) => entry.source === "agent" && entry.agentServer);
  return (
    <li className="border-t border-border/60 px-3 py-2.5 first:border-t-0">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cn("text-sm font-medium", !enabled && "text-muted-foreground")}>
              {preset.name}
            </span>
            <span className="rounded-sm bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
              {preset.target === "roblox" ? "Roblox Studio" : "Builds"}
            </span>
            {!preset.defaultEnabled ? (
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-2xs text-muted-foreground">
                Off by default
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{preset.summary}</p>
          <p className="mt-0.5 text-2xs text-muted-foreground/80">{preset.hint}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-2xs">
            {activeMatches.length > 0 ? (
              <span className="inline-flex items-center gap-1 text-foreground/90">
                <CheckCircle2Icon className="size-3 text-primary" />
                Detected: {activeMatches.map((entry) => entry.name).join(", ")}
              </span>
            ) : matched.length > 0 ? (
              <span className="text-warning-foreground">
                Disabled server: {matched.map((entry) => entry.name).join(", ")}
              </span>
            ) : (
              <span className="text-muted-foreground">Not configured yet</span>
            )}
            {firstT3?.config ? (
              <button
                type="button"
                onClick={() => props.onEdit(firstT3.name, firstT3.config!)}
                className="inline-flex cursor-pointer items-center gap-0.5 text-muted-foreground hover:text-foreground focus-visible:underline focus-visible:outline-none"
              >
                <PencilIcon className="size-2.5" />
                Configure
              </button>
            ) : firstAgent?.agentServer ? (
              <button
                type="button"
                onClick={() => props.onImport(firstAgent.agentServer!, firstAgent.name)}
                className="inline-flex cursor-pointer items-center gap-0.5 text-muted-foreground hover:text-foreground focus-visible:underline focus-visible:outline-none"
              >
                Import to T3
              </button>
            ) : (
              <button
                type="button"
                onClick={props.onAdd}
                className="inline-flex cursor-pointer items-center gap-0.5 text-muted-foreground hover:text-foreground focus-visible:underline focus-visible:outline-none"
              >
                <PlusIcon className="size-2.5" />
                Add server
              </button>
            )}
          </div>
        </div>
        <Switch
          size="sm"
          checked={enabled}
          aria-label={`Toggle ${preset.name}`}
          onCheckedChange={props.onToggle}
        />
      </div>
    </li>
  );
}

export function McpTab(props: { readonly environmentId: EnvironmentId }) {
  const { environmentId } = props;
  const presets = useMcpPresets();
  const settings = useEnvironmentSettings(environmentId);
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings);
  const agentQuery = useEnvironmentQuery(
    serverEnvironment.agentMcpServers({ environmentId, input: {} }),
    useMessages(),
  );

  const t3Configs = settings.mcpServers;
  const t3Entries = Object.entries(t3Configs).toSorted(([a], [b]) => a.localeCompare(b));
  const t3Names = new Set(Object.keys(t3Configs));
  const agentServers = (agentQuery.data?.servers ?? []).filter(
    (server) => !t3Names.has(server.name),
  );
  const allDiscovered = [
    ...t3Entries.map(([name, config]) => ({
      name,
      source: "t3" as const,
      active: config.enabled !== false,
      config,
    })),
    ...agentServers.map((server) => ({
      name: server.name,
      source: "agent" as const,
      active: !isAgentMcpServerOff(settings, server.name),
      agentServer: server,
    })),
  ];
  const allServerNames = allDiscovered.map((entry) => entry.name);

  const dialog = useMcpServerDialog({
    environmentId,
    names: t3Names,
  });

  const toggleT3Server = (name: string, config: McpServerConfig, enabled: boolean) => {
    void updateSettings({
      environmentId,
      input: { patch: { mcpServers: { [name]: { ...config, enabled } } } },
    });
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3">
      {dialog.dialog}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            3D MCP tools{" "}
            <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
              {presets.enabledCount}/{presets.totalCount} on
            </span>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Connect game engines (Roblox, Unreal, Unity, Godot) and 3D asset/generation MCPs.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="outline" size="xs" onClick={dialog.add}>
            <PlusIcon />
            Add server
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled={presets.enabledCount === presets.totalCount}
            onClick={presets.enableAll}
          >
            All on
          </Button>
          <Button
            variant="ghost"
            size="xs"
            disabled={presets.enabledCount === 0}
            onClick={presets.disableAll}
          >
            All off
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Refresh detected MCP servers"
            title="Refresh detected MCP servers"
            onClick={() => agentQuery.refresh()}
          >
            <RefreshCwIcon />
          </Button>
        </div>
      </div>

      {MCP_GROUPS.map((group) => {
        const items = MCP_PRESETS.filter((preset) => preset.group === group.id);
        return (
          <section
            key={group.id}
            aria-label={group.label}
            className="mt-3 overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
          >
            <div className="flex items-center justify-between gap-2 bg-muted/30 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <PlugIcon className="size-3.5 text-muted-foreground" />
                <h3 className="text-xs font-medium">{group.label}</h3>
              </div>
              <span className="font-mono text-2xs text-muted-foreground tabular-nums">
                {items.filter((preset) => presets.isEnabled(preset.id)).length}/{items.length}
              </span>
            </div>
            <ul>
              {items.map((preset) => {
                const matchedNames = new Set(matchServersForPreset(preset, allServerNames));
                return (
                  <PresetRow
                    key={preset.id}
                    preset={preset}
                    enabled={presets.isEnabled(preset.id)}
                    matched={allDiscovered.filter((entry) => matchedNames.has(entry.name))}
                    onToggle={() => presets.toggle(preset.id)}
                    onAdd={dialog.add}
                    onEdit={dialog.edit}
                    onImport={dialog.importServer}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}

      <section
        aria-label="Configured MCP servers"
        className="mt-3 overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
      >
        <div className="flex items-center justify-between gap-2 bg-muted/30 px-3 py-2">
          <h3 className="text-xs font-medium">Configured on this machine</h3>
          <span className="font-mono text-2xs text-muted-foreground tabular-nums">
            {allDiscovered.length}
          </span>
        </div>
        {agentQuery.data === null && agentQuery.error === null && t3Entries.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
            <Spinner size="sm" tone="muted" />
            Reading MCP servers…
          </div>
        ) : allDiscovered.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">
            No MCP servers configured yet. Click <strong>Add server</strong> to add Roblox Studio,
            Tripo3D, Meshy, Rodin, or an image MCP.
          </p>
        ) : (
          <ul>
            {t3Entries.map(([name, config]) => {
              const enabled = config.enabled !== false;
              return (
                <li
                  key={`t3:${name}`}
                  className="flex items-center gap-2 border-t border-border/60 px-3 py-2 first:border-t-0"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "truncate text-xs font-medium",
                        !enabled && "text-muted-foreground",
                      )}
                    >
                      {name}
                    </p>
                    <p className="truncate text-2xs text-muted-foreground">
                      T3 Code · {config.transport.type}
                    </p>
                  </div>
                  <Button variant="ghost" size="xs" onClick={() => dialog.edit(name, config)}>
                    Edit
                  </Button>
                  <Switch
                    size="sm"
                    checked={enabled}
                    aria-label={`Toggle MCP server ${name}`}
                    onCheckedChange={(checked) => toggleT3Server(name, config, checked)}
                  />
                </li>
              );
            })}
            {agentServers.map((server) => {
              const off = isAgentMcpServerOff(settings, server.name);
              const drivers = [...new Set(server.sources.map((s) => s.driver))].join(", ");
              return (
                <li
                  key={`agent:${server.name}`}
                  className="flex items-center gap-2 border-t border-border/60 px-3 py-2 first:border-t-0"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn("truncate text-xs font-medium", off && "text-muted-foreground")}
                    >
                      {server.name}
                    </p>
                    <p className="truncate text-2xs text-muted-foreground">
                      From {drivers || "agent config"}
                      {off ? " · off in T3" : ""}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => dialog.importServer(server, server.name)}
                  >
                    Import to T3
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
