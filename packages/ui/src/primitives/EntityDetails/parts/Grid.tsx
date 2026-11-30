import { useEffect, useMemo, useRef } from "react";
import clsx from "clsx";
import { TabulatorFull as Tabulator, type ColumnDefinition } from "tabulator-tables";
import {
    attributeRowFields,
    entityAttributeRows,
    typeBadgeFormatter,
    type AttributeRowField,
} from "../../../utils/entity";
import "../../../theme/tabulator.css";
import { useEntityDetailsContext } from "../EntityDetails.context";
import classes from "./EntityDetails.module.css";
import type { PartProps } from "./types";

export type EntityDetailsGridProps = PartProps & {
    height?: number | string;
    colorAttributeTypes?: boolean;
};

const ATTRIBUTE_TYPE_COLORS = {
    Property: "#2563eb",
    GeoProperty: "#16a34a",
    Relationship: "#dc2626",
    LanguageProperty: "#7c3aed",
    VocabProperty: "#0891b2",
    ListProperty: "#4f46e5",
    ListRelationship: "#db2777",
    JsonProperty: "#ca8a04",
};

const OPTIONAL_COLUMNS: (ColumnDefinition & { field: AttributeRowField })[] = [
    { title: "unit", field: "unitCode" },
    { title: "datasetId", field: "datasetId" },
    { title: "observedAt", field: "observedAt" },
    { title: "createdAt", field: "createdAt" },
    { title: "modifiedAt", field: "modifiedAt" },
];

export function Grid({ height, colorAttributeTypes = false, className, style }: EntityDetailsGridProps) {
    const { entity, stale } = useEntityDetailsContext("Grid");
    const containerRef = useRef<HTMLDivElement>(null);
    const rows = useMemo(() => entityAttributeRows(entity), [entity]);
    const fields = useMemo(() => attributeRowFields(rows), [rows]);
    const columns = useMemo<ColumnDefinition[]>(
        () => [
            { title: "attribute", field: "key" },
            {
                title: "type",
                field: "type",
                ...(colorAttributeTypes && { formatter: typeBadgeFormatter(ATTRIBUTE_TYPE_COLORS) }),
            },
            { title: "value", field: "value" },
            ...OPTIONAL_COLUMNS.filter(({ field }) => fields.has(field)),
        ],
        [colorAttributeTypes, fields],
    );

    useEffect(() => {
        if (!containerRef.current) return;
        const table = new Tabulator(containerRef.current, {
            data: rows,
            columns,
            layout: "fitColumns",
            selectableRows: false,
            dataTree: true,
            dataTreeStartExpanded: false,
            height,
        });
        return () => table.destroy();
    }, [rows, columns, height]);

    return (
        <div className={clsx(classes.table, className)} style={style} data-stale={stale || undefined}>
            <div ref={containerRef} />
        </div>
    );
}
