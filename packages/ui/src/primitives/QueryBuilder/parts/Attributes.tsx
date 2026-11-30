import { useMemo } from "react";
import clsx from "clsx";
import { Box, Group, SegmentedControl, TagsInput, Text } from "@mantine/core";
import type { QueryBuilderAttributes } from "../QueryBuilder.types";
import { selectedAttributes } from "../queryBuilder.utils";
import { useQueryBuilderContext } from "../QueryBuilder.context";
import classes from "./QueryBuilder.module.css";
import type { PartProps } from "./types";
import { PartLock } from "./PartLock";

type Mode = QueryBuilderAttributes["mode"];

export function Attributes({ className, style }: PartProps) {
    const { types, draft, setDraft } = useQueryBuilderContext("Attributes");
    const available = useMemo(() => selectedAttributes(types, draft.typeKeys), [types, draft.typeKeys]);
    const mode: Mode = draft.attributes?.mode ?? "pick";
    const names = draft.attributes?.names ?? [];

    const set = (next: Mode, list: string[]) => setDraft({ ...draft, attributes: { mode: next, names: list } });

    return (
        <PartLock part="attributes">
            <Box className={clsx(classes.section, className)} style={style}>
                <Group justify="space-between" mb={6}>
                    <Text className={classes.sectionHeader}>Attributes</Text>
                    <SegmentedControl
                        size="xs"
                        aria-label="Attributes to"
                        data={[
                            { value: "pick", label: "Show only" },
                            { value: "omit", label: "Hide" },
                        ]}
                        value={mode}
                        onChange={(next) => set(next as Mode, names)}
                        classNames={{ root: classes.segmented }}
                    />
                </Group>
                <TagsInput
                    size="xs"
                    aria-label={mode === "pick" ? "Attributes to show" : "Attributes to hide"}
                    placeholder={names.length ? undefined : "All attributes"}
                    data={available}
                    value={names}
                    onChange={(list) => set(mode, list)}
                    clearable
                    classNames={{ input: classes.tagsInput }}
                />
            </Box>
        </PartLock>
    );
}
