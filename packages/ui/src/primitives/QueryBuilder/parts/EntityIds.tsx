import clsx from "clsx";
import { Box, Group, SegmentedControl, Text, TextInput } from "@mantine/core";
import type { QueryBuilderEntityIds } from "../QueryBuilder.types";
import { useQueryBuilderContext } from "../QueryBuilder.context";
import classes from "./QueryBuilder.module.css";
import type { PartProps } from "./types";
import { PartLock } from "./PartLock";

type Mode = QueryBuilderEntityIds["mode"];

const PLACEHOLDER: Record<Mode, string> = {
    ids: "urn:ngsi-ld:Building:b001, …",
    pattern: "urn:ngsi-ld:Building:.*",
};

export function EntityIds({ className, style }: PartProps) {
    const { draft, setDraft } = useQueryBuilderContext("EntityIds");
    const mode: Mode = draft.entityIds?.mode ?? "ids";
    const value = draft.entityIds?.value ?? "";

    const set = (next: Mode, text: string) => setDraft({ ...draft, entityIds: { mode: next, value: text } });

    return (
        <PartLock part="entityIds">
            <Box className={clsx(classes.section, className)} style={style}>
                <Group justify="space-between" mb={6}>
                    <Text className={classes.sectionHeader}>Entities</Text>
                    <SegmentedControl
                        size="xs"
                        aria-label="Match entities by"
                        data={[
                            { value: "ids", label: "Ids" },
                            { value: "pattern", label: "Pattern" },
                        ]}
                        value={mode}
                        onChange={(next) => set(next as Mode, value)}
                        classNames={{ root: classes.segmented }}
                    />
                </Group>
                <TextInput
                    size="xs"
                    aria-label={mode === "ids" ? "Entity ids" : "Entity id pattern"}
                    placeholder={PLACEHOLDER[mode]}
                    value={value}
                    onChange={(e) => set(mode, e.currentTarget.value)}
                    classNames={{ input: classes.conditionInput }}
                />
            </Box>
        </PartLock>
    );
}
