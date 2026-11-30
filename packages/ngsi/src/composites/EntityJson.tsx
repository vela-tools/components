import { useState, type CSSProperties } from "react";
import { Group, SegmentedControl, Stack } from "@mantine/core";
import { JsonLdViewer } from "@vela-tools/ui";
import type { EntityFormat } from "../adapters";
import { useEntity } from "../hooks/useEntity";
import { useNgsiSelector } from "../hooks/useNgsiSelector";
import { QueryError } from "./QueryError";

export type EntityJsonProps = {
    entityId?: string;
    emptyText?: string;
    showFormat?: boolean;
    className?: string;
    style?: CSSProperties;
};

const FORMATS: { value: EntityFormat; label: string }[] = [
    { value: "normalized", label: "Normalized" },
    { value: "concise", label: "Concise" },
    { value: "simplified", label: "Simplified" },
];

const formatStyle: CSSProperties = { padding: "4px var(--mantine-spacing-sm)" };

export function EntityJson({ entityId: pinnedId, emptyText, showFormat = false, className, style }: EntityJsonProps) {
    const sharedEntityId = useNgsiSelector((s) => s.entityId);
    const [format, setFormat] = useState<EntityFormat>("normalized");
    const entity = useEntity(pinnedId ?? sharedEntityId, { format: showFormat ? format : "normalized" });
    return (
        <Stack gap={0} className={className} style={style}>
            {showFormat && (
                <Group style={formatStyle}>
                    <SegmentedControl
                        size="xs"
                        aria-label="Representation"
                        data={FORMATS}
                        value={format}
                        onChange={(value) => setFormat(value as EntityFormat)}
                    />
                </Group>
            )}
            <QueryError error={entity.error} />
            <JsonLdViewer data={entity.data ?? null} emptyText={emptyText} />
        </Stack>
    );
}
