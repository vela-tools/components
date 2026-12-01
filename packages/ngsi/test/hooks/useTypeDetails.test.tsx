import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EntitySource, NgsiAdapters } from "../../src/adapters";
import { useTypeDetails } from "../../src/hooks/useTypeDetails";
import { NgsiProvider } from "../../src/runtime/NgsiProvider";
import { createMockNgsiAdapter } from "../../src/testing/createMockNgsiAdapter";
import { fixtureTypes } from "../../src/testing/fixtures";
import type { EntityTypeInfo, EntityTypeRef } from "../../src/types";

let queryClient: QueryClient;
let adapters: NgsiAdapters;
let typeDetails: ReturnType<typeof vi.fn<NonNullable<EntitySource["typeDetails"]>>>;

const infoOf = (type: EntityTypeRef): EntityTypeInfo => ({
    type,
    attributes: [{ name: "owner", kind: "Relationship", kinds: ["Relationship"] }],
    count: 1,
});

beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const mock = createMockNgsiAdapter();
    typeDetails = vi.fn<NonNullable<EntitySource["typeDetails"]>>(async (type) =>
        type.type === "Unknown" ? null : infoOf(type),
    );
    adapters = { ...mock, entities: { ...mock.entities, typeDetails } };
});

afterEach(cleanup);

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            <NgsiProvider broker={{ id: "test", name: "Test" }} adapters={adapters}>
                {children}
            </NgsiProvider>
        </QueryClientProvider>
    );
}

describe("useTypeDetails", () => {
    it("asks for nothing when no type is picked", () => {
        const { result } = renderHook(() => useTypeDetails([]), { wrapper: Wrapper });
        expect(result.current).toEqual({ details: [], isLoading: false });
        expect(typeDetails).not.toHaveBeenCalled();
    });

    it("loads the details of every picked type", async () => {
        const types = [fixtureTypes.Camera, fixtureTypes.OSMPlace];
        const { result } = renderHook(() => useTypeDetails(types), { wrapper: Wrapper });
        expect(result.current.isLoading).toBe(true);
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.details).toEqual(types.map(infoOf));
        expect(typeDetails).toHaveBeenCalledTimes(2);
    });

    it("asks for a type once, also when it is picked again or another type is added", async () => {
        const { result, rerender } = renderHook(({ types }) => useTypeDetails(types), {
            wrapper: Wrapper,
            initialProps: { types: [fixtureTypes.Camera] },
        });
        await waitFor(() => expect(result.current.details).toHaveLength(1));
        rerender({ types: [] });
        rerender({ types: [fixtureTypes.Camera, fixtureTypes.OSMPlace] });
        await waitFor(() => expect(result.current.details).toHaveLength(2));
        expect(typeDetails.mock.calls.map(([t]) => t.type)).toEqual(["Camera", "OSMPlace"]);
    });

    it("returns the same details while nothing changes", async () => {
        const types = [fixtureTypes.Camera];
        const { result, rerender } = renderHook(() => useTypeDetails(types), { wrapper: Wrapper });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        const first = result.current.details;
        rerender();
        expect(result.current.details).toBe(first);
    });

    it("leaves out a type the broker gives no details for", async () => {
        const { result } = renderHook(() => useTypeDetails([fixtureTypes.Camera, { type: "Unknown" }]), {
            wrapper: Wrapper,
        });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.details.map((d) => d.type.type)).toEqual(["Camera"]);
    });

    it("leaves out a type whose request fails", async () => {
        typeDetails.mockImplementation(async (type) => {
            if (type.type === "Camera") throw new Error("broker down");
            return infoOf(type);
        });
        const { result } = renderHook(() => useTypeDetails([fixtureTypes.Camera, fixtureTypes.OSMPlace]), {
            wrapper: Wrapper,
        });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.details.map((d) => d.type.type)).toEqual(["OSMPlace"]);
    });

    it("asks for nothing when the adapter has no typeDetails", () => {
        const { typeDetails: _, ...entities } = adapters.entities;
        adapters = { ...adapters, entities };
        const { result } = renderHook(() => useTypeDetails([fixtureTypes.Camera]), { wrapper: Wrapper });
        expect(result.current.details).toEqual([]);
        expect(typeDetails).not.toHaveBeenCalled();
    });

    it("caches the details under the broker's types key", async () => {
        renderHook(() => useTypeDetails([fixtureTypes.Camera]), { wrapper: Wrapper });
        await waitFor(() => expect(typeDetails).toHaveBeenCalledTimes(1));
        const keys = queryClient
            .getQueryCache()
            .getAll()
            .map((q) => q.queryKey);
        expect(keys).toContainEqual([
            "ngsi",
            "test",
            "types",
            "details",
            "https://smartdatamodels.org/dataModel.Device/Camera",
        ]);
    });
});
