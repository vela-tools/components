import type {
    EntityQuery,
    EntityTypeInfo,
    EntityTypeRef,
    NgsiLdEntity,
    Notification,
    SourceIdentity,
    SavedQuery,
    Subscription,
    SubscriptionDraft,
    SubscriptionPatch,
    SubscriptionStatusChange,
} from "./types";

export type AdapterOptions = { signal?: AbortSignal };

export type EntityFormat = "normalized" | "concise" | "simplified";

export type EntityReadOptions = { sysAttrs?: boolean; lang?: string; format?: EntityFormat };

export interface EntitySource {
    listTypes(opts?: AdapterOptions): Promise<EntityTypeInfo[]>;
    typeDetails?(type: EntityTypeRef, opts?: AdapterOptions): Promise<EntityTypeInfo | null>;
    queryEntities(
        query: EntityQuery,
        opts?: AdapterOptions & Pick<EntityReadOptions, "sysAttrs">,
    ): Promise<{ entities: NgsiLdEntity[]; total?: number }>;
    getEntity(id: string, opts?: AdapterOptions & EntityReadOptions): Promise<NgsiLdEntity | null>;
}

export interface SubscriptionStore {
    list(opts?: AdapterOptions): Promise<Subscription[]>;
    get(id: string, opts?: AdapterOptions): Promise<Subscription | null>;
    create(draft: SubscriptionDraft, opts?: AdapterOptions): Promise<Subscription>;
    update(id: string, patch: SubscriptionPatch, opts?: AdapterOptions): Promise<void>;
    setStatus(id: string, status: SubscriptionStatusChange, opts?: AdapterOptions): Promise<void>;
    remove(id: string, opts?: AdapterOptions): Promise<void>;
}

export interface NotificationSource {
    list(query: { subscriptionId?: string; limit?: number }, opts?: AdapterOptions): Promise<Notification[]>;
}

export type TemporalQuery = { entityId: string; attrs: string[]; from: string; to: string; lastN?: number };

export interface TemporalSource {
    history(query: TemporalQuery, opts?: AdapterOptions): Promise<NgsiLdEntity>;
}

export interface LiveSource {
    watch(query: EntityQuery, onChange: (entities: NgsiLdEntity[]) => void): () => void;
}

export interface SavedQueryStore {
    list(opts?: AdapterOptions): Promise<SavedQuery[]>;
    save(query: Omit<SavedQuery, "id" | "createdAt">, opts?: AdapterOptions): Promise<SavedQuery>;
    update(query: SavedQuery, opts?: AdapterOptions): Promise<SavedQuery>;
    remove(id: string, opts?: AdapterOptions): Promise<void>;
}

export interface BrokerInfoSource {
    listContexts(opts?: AdapterOptions): Promise<string[]>;
    sourceIdentity(opts?: AdapterOptions): Promise<SourceIdentity | null>;
}

export type NgsiAdapters = {
    entities: EntitySource;
    subscriptions?: SubscriptionStore;
    notifications?: NotificationSource;
    temporal?: TemporalSource;
    live?: LiveSource;
    savedQueries?: SavedQueryStore;
    brokerInfo?: BrokerInfoSource;
};
