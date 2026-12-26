// Everything T3 Code's own files import from 3D Models.
import { parseScopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { BoxIcon } from "lucide-react";
import { Component, lazy, Suspense, type ReactNode } from "react";

import { useRightPanelStore } from "~/rightPanelStore";

const ModelsPanel = lazy(() => import("./ModelsPanel"));

export const MODELS_TAB_TITLE = "3D Models";
export const ModelsTabIcon = () => <BoxIcon className="size-3 shrink-0" />;

/** The panel's launcher and its entry in the + menu. Pages without a thread have neither. */
export function modelsTabActions(scope: string | null | undefined) {
  const ref = scope ? parseScopedThreadKey(scope) : null;
  if (!ref) return [];
  return [
    {
      label: MODELS_TAB_TITLE,
      description: "Describe an object and get a 3D model.",
      icon: BoxIcon,
      shortcut: "3",
      available: true,
      disabledReason: "",
      onClick: () => useRightPanelStore.getState().open(ref, "models3d"),
    },
  ];
}

class Guard extends Component<{ readonly children: ReactNode }, { readonly error: unknown }> {
  override state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    if (this.state.error === null) return this.props.children;
    return (
      <p role="alert" className="p-4 text-sm text-muted-foreground">
        3D Models stopped: {String(this.state.error)}. Close this tab and open it again.
      </p>
    );
  }
}

export function ModelsTab(props: { readonly threadRef: ScopedThreadRef }) {
  return (
    <Guard>
      <Suspense fallback={null}>
        <ModelsPanel key={props.threadRef.environmentId} threadRef={props.threadRef} />
      </Suspense>
    </Guard>
  );
}
