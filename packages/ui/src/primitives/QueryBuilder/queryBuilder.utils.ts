import type {
    QueryBuilderCondition,
    QueryBuilderGeo,
    QueryBuilderOperator,
    QueryBuilderType,
} from "./QueryBuilder.types";

export const EXISTS_OPERATOR = "exists";

const COMPARE = [">", ">=", "<", "<=", "==", "!=", "~="];
const MATCH = ["==", "!=", "~=", EXISTS_OPERATOR];

export const DEFAULT_OPERATORS: QueryBuilderOperator[] = [
    ...COMPARE.map((op) => ({ value: op, label: op })),
    { value: EXISTS_OPERATOR, label: "exists" },
];

const KNOWN_OPERATORS = new Set([...COMPARE, EXISTS_OPERATOR]);

const KIND_OPERATORS = new Map<string, readonly string[]>([
    ["Property", [...COMPARE, EXISTS_OPERATOR]],
    ["ListProperty", [...COMPARE, EXISTS_OPERATOR]],
    ["Relationship", MATCH],
    ["ListRelationship", MATCH],
    ["LanguageProperty", MATCH],
    ["VocabProperty", MATCH],
    ["GeoProperty", [EXISTS_OPERATOR]],
    ["JsonProperty", [EXISTS_OPERATOR]],
]);

export const needsValue = (operator: string) => operator !== EXISTS_OPERATOR;

export const kindsOf = (kinds: Record<string, string[]> | undefined, name: string): string[] | undefined =>
    kinds && Object.prototype.hasOwnProperty.call(kinds, name) ? kinds[name] : undefined;

export function operatorsFor(
    operators: QueryBuilderOperator[],
    kinds: readonly string[] | undefined,
): QueryBuilderOperator[] {
    const rules = (kinds ?? []).flatMap((kind) => {
        const allowed = KIND_OPERATORS.get(kind);
        return allowed ? [allowed] : [];
    });
    if (!rules.length) return operators;
    return operators.filter((o) => !KNOWN_OPERATORS.has(o.value) || rules.every((r) => r.includes(o.value)));
}

export function selectedAttributeKinds(types: QueryBuilderType[], typeKeys: string[]): Record<string, string[]> {
    const kinds = new Map<string, Set<string> | null>();
    for (const t of types) {
        if (!typeKeys.includes(t.key)) continue;
        for (const name of t.properties) {
            const known = kindsOf(t.attributeKinds, name);
            const sofar = kinds.get(name);
            if (!known || sofar === null) kinds.set(name, null);
            else kinds.set(name, new Set([...(sofar ?? []), ...known]));
        }
    }
    return Object.fromEntries([...kinds].flatMap(([name, set]) => (set ? [[name, [...set]]] : [])));
}

let nextConditionId = 0;

export function newQueryCondition(values: Partial<Omit<QueryBuilderCondition, "id">> = {}): QueryBuilderCondition {
    return { property: "", operator: ">", value: "", ...values, id: `qbc-${++nextConditionId}` };
}

export function filterTypes(types: QueryBuilderType[], search: string): QueryBuilderType[] {
    const q = search.trim().toLowerCase();
    return q ? types.filter((t) => t.label.toLowerCase().startsWith(q)) : types;
}

export function allTypesSelected(types: QueryBuilderType[], typeKeys: string[]): boolean {
    return types.length > 0 && types.every((t) => typeKeys.includes(t.key));
}

export function toggleTypeKey(typeKeys: string[], key: string): string[] {
    return typeKeys.includes(key) ? typeKeys.filter((k) => k !== key) : [...typeKeys, key];
}

export function totalCount(types: QueryBuilderType[]): number | undefined {
    const counts = types.flatMap((t) => (t.count === undefined ? [] : [t.count]));
    return counts.length ? counts.reduce((sum, n) => sum + n, 0) : undefined;
}

export function selectedProperties(types: QueryBuilderType[], typeKeys: string[]): string[] {
    return [...new Set(types.filter((t) => typeKeys.includes(t.key)).flatMap((t) => t.properties))];
}

export function selectedAttributes(types: QueryBuilderType[], typeKeys: string[]): string[] {
    const selected = types.filter((t) => typeKeys.includes(t.key));
    return [...new Set(selected.flatMap((t) => t.attributes ?? t.properties))].sort();
}

export function updateCondition(
    conditions: QueryBuilderCondition[],
    id: string,
    field: keyof Omit<QueryBuilderCondition, "id">,
    value: string,
): QueryBuilderCondition[] {
    return conditions.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, [field]: value };
        return field === "operator" && !needsValue(value) ? { ...next, value: "" } : next;
    });
}

export function setConditionProperty(
    conditions: QueryBuilderCondition[],
    id: string,
    property: string,
    allowed: QueryBuilderOperator[],
): QueryBuilderCondition[] {
    return conditions.map((c) => {
        if (c.id !== id) return c;
        const operator = allowed.some((o) => o.value === c.operator) ? c.operator : (allowed[0]?.value ?? c.operator);
        return { ...c, property, operator, value: needsValue(operator) ? c.value : "" };
    });
}

export function removeCondition(conditions: QueryBuilderCondition[], id: string): QueryBuilderCondition[] {
    return conditions.length > 1 ? conditions.filter((c) => c.id !== id) : conditions;
}

export function geoLabel(geo: QueryBuilderGeo | null): string {
    if (!geo) return "No region set";
    return `${geo.label ?? `${geo.lat}°, ${geo.lon}°`} · ${geo.radiusKm} km`;
}

export function sameGeo(a: QueryBuilderGeo | null, b: QueryBuilderGeo | null): boolean {
    if (!a || !b) return a === b;
    return a.lat === b.lat && a.lon === b.lon && a.radiusKm === b.radiusKm && a.label === b.label;
}

const toNumber = (v: number | string) => (typeof v === "number" ? v : v.trim() === "" ? Number.NaN : Number(v));

export function geoFromInputs(
    lat: number | string,
    lon: number | string,
    radiusKm: number | string,
    label?: string,
): QueryBuilderGeo | null {
    const [la, lo, r] = [toNumber(lat), toNumber(lon), toNumber(radiusKm)];
    if (!Number.isFinite(la) || la < -90 || la > 90) return null;
    if (!Number.isFinite(lo) || lo < -180 || lo > 180) return null;
    if (!Number.isFinite(r) || r <= 0) return null;
    const name = label?.trim();
    return name ? { label: name, lat: la, lon: lo, radiusKm: r } : { lat: la, lon: lo, radiusKm: r };
}
