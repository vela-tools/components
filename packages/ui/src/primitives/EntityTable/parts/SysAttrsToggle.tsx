import type { ReactNode } from "react";
import { Button } from "@mantine/core";
import { useEntityTableContext } from "../EntityTable.context";
import type { PartProps } from "./types";

export type EntityTableSysAttrsToggleProps = PartProps & { label?: ReactNode };

export function SysAttrsToggle({ label = "System attrs", className, style }: EntityTableSysAttrsToggleProps) {
    const { sysAttrs = false, setSysAttrs } = useEntityTableContext("SysAttrsToggle");
    if (!setSysAttrs) return null;
    return (
        <Button
            variant={sysAttrs ? "light" : "default"}
            size="compact-xs"
            w={100}
            aria-pressed={sysAttrs}
            title="Ask the broker for createdAt and modifiedAt"
            onClick={() => setSysAttrs(!sysAttrs)}
            className={className}
            style={style}
        >
            {label}
        </Button>
    );
}
