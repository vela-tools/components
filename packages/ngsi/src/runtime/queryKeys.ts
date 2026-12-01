import type { EntityReadOptions, NotificationSource } from "../adapters";
import { fullType } from "../query/params";
import type { EntityQuery, EntityTypeRef } from "../types";

export type NotificationQuery = Parameters<NotificationSource["list"]>[0];

function readKey(read: EntityReadOptions | undefined): EntityReadOptions | undefined {
    if (!read) return undefined;
    const key: EntityReadOptions = {
        ...(read.sysAttrs && { sysAttrs: true }),
        ...(read.lang && { lang: read.lang }),
        ...(read.format && read.format !== "normalized" && { format: read.format }),
    };
    return Object.keys(key).length ? key : undefined;
}

const withRead = <K extends readonly unknown[]>(key: K, read: EntityReadOptions | undefined) => {
    const r = readKey(read);
    return r ? ([...key, r] as const) : key;
};

export const ngsiKeys = {
    all: (brokerId: string) => ["ngsi", brokerId] as const,
    types: (brokerId: string) => ["ngsi", brokerId, "types"] as const,
    typeDetails: (brokerId: string, type: EntityTypeRef) =>
        ["ngsi", brokerId, "types", "details", fullType(type)] as const,
    entityLists: (brokerId: string) => ["ngsi", brokerId, "entities"] as const,
    entities: (brokerId: string, query: EntityQuery, read?: Pick<EntityReadOptions, "sysAttrs">) =>
        withRead(["ngsi", brokerId, "entities", query] as const, read),
    entityById: (brokerId: string) => ["ngsi", brokerId, "entity"] as const,
    entity: (brokerId: string, entityId: string | null, read?: EntityReadOptions) =>
        withRead(["ngsi", brokerId, "entity", entityId] as const, read),
    subscriptions: (brokerId: string) => ["ngsi", brokerId, "subscriptions"] as const,
    notificationLists: (brokerId: string) => ["ngsi", brokerId, "notifications"] as const,
    notifications: (brokerId: string, query: NotificationQuery) => ["ngsi", brokerId, "notifications", query] as const,
    savedQueries: (brokerId: string) => ["ngsi", brokerId, "savedQueries"] as const,
    contexts: (brokerId: string) => ["ngsi", brokerId, "contexts"] as const,
    sourceIdentity: (brokerId: string) => ["ngsi", brokerId, "sourceIdentity"] as const,
};
