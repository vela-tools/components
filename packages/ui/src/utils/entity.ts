import type { CellComponent } from "tabulator-tables";
import { lightenColor } from "./color";

export type EntityRecord = {
    id: string;
    type: string;
    [key: string]: unknown;
};

export type AttributeRow = {
    key: string;
    type?: string;
    value: unknown;
    unitCode?: string;
    datasetId?: string;
    observedAt?: string;
    createdAt?: string;
    modifiedAt?: string;
    _children?: AttributeRow[];
};

export type AttributeRowField = "unitCode" | "datasetId" | "observedAt" | "createdAt" | "modifiedAt";

type ColumnGroup = {
    type: string;
    attributes: string[];
};

type AttributeInstance = {
    type?: string;
    value?: unknown;
    object?: unknown;
    languageMap?: unknown;
    vocab?: unknown;
    valueList?: unknown;
    objectList?: unknown;
    json?: unknown;
    unitCode?: string;
    datasetId?: string;
    observedAt?: string;
    modifiedAt?: string;
    createdAt?: string;
};

const META_KEYS = new Set(["@context"]);
const ID_KEYS = new Set(["id", "type"]);
const INSTANCE_META = new Set([
    "type",
    "unitCode",
    "datasetId",
    "instanceId",
    "observedAt",
    "createdAt",
    "modifiedAt",
    "deletedAt",
]);

const VALUE_MEMBERS = new Set([
    "value",
    "object",
    "objectType",
    "languageMap",
    "lang",
    "vocab",
    "valueList",
    "objectList",
    "json",
]);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function displayValue(value: unknown): unknown {
    if (value === null || value === undefined) return value;
    if (typeof value === "object") return JSON.stringify(value);
    return value;
}

function listText(items: unknown): string | undefined {
    if (!Array.isArray(items)) return undefined;
    return items
        .map((item) => (isObject(item) || Array.isArray(item) ? JSON.stringify(item) : String(item)))
        .join(", ");
}

function termsText(terms: unknown): unknown {
    return Array.isArray(terms) ? listText(terms) : terms;
}

function languageText(map: unknown): string | undefined {
    if (!isObject(map)) return undefined;
    return Object.entries(map)
        .map(([lang, text]) => `${lang}: ${termsText(text)}`)
        .join(" · ");
}

function targetsText(objectList: unknown): string | undefined {
    if (!Array.isArray(objectList)) return undefined;
    return listText(objectList.map((item) => (isObject(item) && "object" in item ? item.object : item)));
}

function otherText(attr: AttributeInstance): unknown {
    if ("value" in attr) return displayValue(attr.value);
    const rest = Object.fromEntries(Object.entries(attr).filter(([k]) => !INSTANCE_META.has(k)));
    return Object.keys(rest).length ? JSON.stringify(rest) : undefined;
}

function instanceValue(attr: AttributeInstance): unknown {
    switch (attr.type) {
        case "Property":
            return displayValue(attr.value);
        case "GeoProperty": {
            const geo = attr.value as { type?: string; coordinates?: unknown } | undefined;
            return geo ? `${geo.type ?? ""} ${JSON.stringify(geo.coordinates ?? null)}` : undefined;
        }
        case "Relationship":
            return termsText(attr.object);
        case "LanguageProperty":
            return languageText(attr.languageMap);
        case "VocabProperty":
            return termsText(attr.vocab);
        case "ListProperty":
            return listText(attr.valueList);
        case "ListRelationship":
            return targetsText(attr.objectList);
        case "JsonProperty":
            return attr.json === undefined ? undefined : JSON.stringify(attr.json);
        default:
            return otherText(attr);
    }
}

function withUnit(value: unknown, unitCode: string | undefined): unknown {
    return unitCode && value !== undefined && value !== null ? `${value} ${unitCode}` : value;
}

function asInstances(raw: unknown): AttributeInstance[] {
    const list = Array.isArray(raw) ? raw : [raw];
    return list.filter((a): a is AttributeInstance => isObject(a));
}

function cellValue(raw: unknown): unknown {
    const instances = asInstances(raw);
    if (instances.length === 0) return displayValue(raw);
    const main = instances.find((i) => i.datasetId === undefined) ?? instances[0];
    const value = withUnit(instanceValue(main), main.unitCode);
    return instances.length > 1 ? `${value ?? ""} (+${instances.length - 1})` : value;
}

function isSubAttribute(key: string, raw: unknown): boolean {
    if (INSTANCE_META.has(key) || VALUE_MEMBERS.has(key) || key.startsWith("previous")) return false;
    return asInstances(raw).some((i) => typeof i.type === "string");
}

function instanceRow(key: string, attr: AttributeInstance, datasetId?: string): AttributeRow {
    const children = Object.entries(attr)
        .filter(([k, v]) => isSubAttribute(k, v))
        .map(([k, v]) => attributeRow(k, v));
    return {
        key,
        type: attr.type,
        value: instanceValue(attr),
        ...(attr.unitCode && { unitCode: attr.unitCode }),
        ...((datasetId ?? attr.datasetId) && { datasetId: datasetId ?? attr.datasetId }),
        ...(attr.observedAt && { observedAt: attr.observedAt }),
        ...(attr.createdAt && { createdAt: attr.createdAt }),
        ...(attr.modifiedAt && { modifiedAt: attr.modifiedAt }),
        ...(children.length > 0 && { _children: children }),
    };
}

function attributeRow(key: string, raw: unknown): AttributeRow {
    const instances = asInstances(raw);
    if (instances.length === 0) return { key, value: displayValue(raw) };
    if (instances.length === 1) return instanceRow(key, instances[0]);
    const types = new Set(instances.map((i) => i.type));
    return {
        key,
        type: types.size === 1 ? instances[0].type : undefined,
        value: `${instances.length} instances`,
        _children: instances.map((i) => instanceRow(key, i, i.datasetId ?? "default")),
    };
}

export function entityAttributeRows(
    entity: EntityRecord | null | undefined,
    { includeIdAndType = false }: { includeIdAndType?: boolean } = {},
): AttributeRow[] {
    if (!entity) return [];
    const rows: AttributeRow[] = [];
    for (const [key, raw] of Object.entries(entity)) {
        if (META_KEYS.has(key)) continue;
        if (ID_KEYS.has(key)) {
            if (includeIdAndType) rows.push({ key, value: raw });
            continue;
        }
        rows.push(attributeRow(key, raw));
    }
    return rows;
}

export function attributeRowFields(rows: AttributeRow[]): Set<AttributeRowField> {
    const fields = new Set<AttributeRowField>();
    const visit = (row: AttributeRow) => {
        for (const field of ["unitCode", "datasetId", "observedAt", "createdAt", "modifiedAt"] as const)
            if (row[field] !== undefined) fields.add(field);
        row._children?.forEach(visit);
    };
    rows.forEach(visit);
    return fields;
}

export type EntityRow = Record<string, unknown> & { id: string; _raw: EntityRecord };

export function entityRows(entities: EntityRecord[]): EntityRow[] {
    return entities.map((entity) => {
        const row: EntityRow = { id: entity.id, _raw: entity };
        for (const [key, raw] of Object.entries(entity)) {
            if (META_KEYS.has(key)) continue;
            row[key] = ID_KEYS.has(key) ? raw : cellValue(raw);
        }
        return row;
    });
}

export function columnGroups(entities: EntityRecord[]): ColumnGroup[] {
    const groups = new Map<string, Set<string>>();
    for (const entity of entities) {
        const attrs = groups.get(entity.type) ?? new Set<string>();
        for (const key of Object.keys(entity)) {
            if (!META_KEYS.has(key) && !ID_KEYS.has(key)) attrs.add(key);
        }
        groups.set(entity.type, attrs);
    }
    return Array.from(groups, ([type, attrs]) => ({ type, attributes: Array.from(attrs) }));
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function typeBadgeFormatter(colors?: Record<string, string>) {
    return (cell: CellComponent): string => {
        const value = escapeHtml(String(cell.getValue() ?? ""));
        if (!colors) return value;
        const color = colors[cell.getValue() as string] ?? "#868e96";
        const background = lightenColor(color, 95);
        const border = lightenColor(color, 75);
        return `<span style="background:${background};color:${color};padding:0 8px;border-radius:4px;border:1px solid ${border};font-size:11px;font-weight:500;">${value}</span>`;
    };
}
