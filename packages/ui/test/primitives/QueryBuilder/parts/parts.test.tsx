import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { newQueryCondition } from "../../../../src/primitives/QueryBuilder/queryBuilder.utils";
import { fakeQueryBuilderContext, fakeSavedQueries, queryDraft } from "../../../queryBuilderContext";
import { renderPart } from "../../../renderPart";
import { QueryBuilderProvider } from "../../../../src/primitives/QueryBuilder/QueryBuilder.context";
import { Actions } from "../../../../src/primitives/QueryBuilder/parts/Actions";
import { Conditions } from "../../../../src/primitives/QueryBuilder/parts/Conditions";
import { EntityTypes } from "../../../../src/primitives/QueryBuilder/parts/EntityTypes";
import { EntityIds } from "../../../../src/primitives/QueryBuilder/parts/EntityIds";
import { Attributes } from "../../../../src/primitives/QueryBuilder/parts/Attributes";
import { Error } from "../../../../src/primitives/QueryBuilder/parts/Error";
import { GeoRegion } from "../../../../src/primitives/QueryBuilder/parts/GeoRegion";
import { Preview } from "../../../../src/primitives/QueryBuilder/parts/Preview";
import { SavedQueries } from "../../../../src/primitives/QueryBuilder/parts/SavedQueries";

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const typeRow = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}\\b`) });

describe("QueryBuilder.EntityTypes", () => {
    it("toggles a type into the draft", () => {
        const context = fakeQueryBuilderContext();
        renderPart(<EntityTypes />, QueryBuilderProvider, context);
        expect(typeRow("Camera").getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(typeRow("Sensor"));
        expect(context.setDraft).toHaveBeenCalledWith({ ...context.draft, typeKeys: ["Camera", "Sensor"] });
    });

    it("selects all types", () => {
        const context = fakeQueryBuilderContext();
        renderPart(<EntityTypes />, QueryBuilderProvider, context);
        fireEvent.click(button("Select all types"));
        expect(context.setDraft).toHaveBeenCalledWith({ ...context.draft, typeKeys: ["Camera", "Sensor"] });
    });

    it("narrows the list by search", () => {
        renderPart(<EntityTypes />, QueryBuilderProvider, fakeQueryBuilderContext());
        fireEvent.change(screen.getByRole("textbox", { name: "Search types" }), { target: { value: "sen" } });
        expect(screen.queryByRole("button", { name: /^Camera/ })).toBeNull();
        expect(typeRow("Sensor")).toBeTruthy();
    });
});

describe("QueryBuilder.Conditions", () => {
    it("adds a condition", () => {
        const context = fakeQueryBuilderContext();
        renderPart(<Conditions />, QueryBuilderProvider, context);
        fireEvent.click(button("Add Condition"));
        const next = vi.mocked(context.setDraft).mock.calls[0][0];
        expect(next.conditions).toHaveLength(2);
        expect(next.conditions[0]).toBe(context.draft.conditions[0]);
    });

    it("removes a condition but never the last one", () => {
        const [first, second] = [
            newQueryCondition({ property: "status" }),
            newQueryCondition({ property: "temperature" }),
        ];
        const context = fakeQueryBuilderContext({ draft: queryDraft({ conditions: [first, second] }) });
        renderPart(<Conditions />, QueryBuilderProvider, context);
        fireEvent.click(screen.getAllByRole("button", { name: "Remove condition" })[0]);
        expect(context.setDraft).toHaveBeenCalledWith({ ...context.draft, conditions: [second] });
    });

    it("disables removing the only condition", () => {
        renderPart(<Conditions />, QueryBuilderProvider, fakeQueryBuilderContext());
        expect(button("Remove condition").disabled).toBe(true);
    });

    it("disables the value of an exists row", () => {
        const context = fakeQueryBuilderContext({
            draft: queryDraft({ conditions: [newQueryCondition({ property: "status", operator: "exists" })] }),
        });
        renderPart(<Conditions />, QueryBuilderProvider, context);
        expect((screen.getByRole("textbox", { name: "Value" }) as HTMLInputElement).disabled).toBe(true);
    });

    const kindTypes = [
        {
            key: "Device",
            label: "Device",
            properties: ["level", "installedIn", "location"],
            attributeKinds: { installedIn: ["Relationship"], location: ["GeoProperty"] },
        },
    ];
    const operatorOptions = () => {
        fireEvent.click(screen.getByLabelText("Operator", { selector: "input" }));
        return screen.getAllByRole("option").map((o) => o.textContent);
    };

    it("offers only the operators that fit the attribute's kind", () => {
        renderPart(
            <Conditions />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({
                types: kindTypes,
                draft: queryDraft({
                    typeKeys: ["Device"],
                    conditions: [newQueryCondition({ property: "installedIn", operator: "==" })],
                }),
            }),
        );
        expect(operatorOptions()).toEqual(["==", "!=", "~=", "exists"]);
    });

    it("offers every operator for an attribute without a known kind", () => {
        renderPart(
            <Conditions />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({
                types: kindTypes,
                draft: queryDraft({ typeKeys: ["Device"], conditions: [newQueryCondition({ property: "level" })] }),
            }),
        );
        expect(operatorOptions()).toHaveLength(8);
    });

    it("shows the kind next to the attribute", () => {
        renderPart(
            <Conditions />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({
                types: kindTypes,
                draft: queryDraft({ typeKeys: ["Device"], conditions: [newQueryCondition()] }),
            }),
        );
        fireEvent.click(screen.getByLabelText("Property", { selector: "input" }));
        expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
            "level",
            "installedInRelationship",
            "locationGeoProperty",
        ]);
    });

    it("switches to a fitting operator when the attribute changes", () => {
        const context = fakeQueryBuilderContext({
            types: kindTypes,
            draft: queryDraft({
                typeKeys: ["Device"],
                conditions: [newQueryCondition({ property: "level", operator: ">", value: "3" })],
            }),
        });
        renderPart(<Conditions />, QueryBuilderProvider, context);
        fireEvent.click(screen.getByLabelText("Property", { selector: "input" }));
        fireEvent.click(screen.getByRole("option", { name: /^location/ }));
        const next = vi.mocked(context.setDraft).mock.calls[0][0];
        expect(next.conditions[0]).toMatchObject({ property: "location", operator: "exists", value: "" });
    });

    it("keeps an operator that doesn't fit and marks it", () => {
        renderPart(
            <Conditions />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({
                types: kindTypes,
                draft: queryDraft({
                    typeKeys: ["Device"],
                    conditions: [newQueryCondition({ property: "installedIn", operator: ">", value: "x" })],
                }),
            }),
        );
        const operator = screen.getByLabelText("Operator", { selector: "input" }) as HTMLInputElement;
        expect(operator.value).toBe(">");
        expect(operator.getAttribute("aria-invalid")).toBe("true");
        expect(operator.title).toBe("> doesn't fit Relationship");
    });

    it("switches to text mode seeded from the preview", () => {
        const context = fakeQueryBuilderContext();
        renderPart(<Conditions />, QueryBuilderProvider, context);
        fireEvent.click(button("Text"));
        expect(context.setDraft).toHaveBeenCalledWith({ ...context.draft, mode: "text", text: context.preview });
    });

    it("edits the text query in text mode", () => {
        const context = fakeQueryBuilderContext({ draft: queryDraft({ mode: "text", text: "type=Camera" }) });
        renderPart(<Conditions />, QueryBuilderProvider, context);
        fireEvent.change(screen.getByRole("textbox", { name: "Query text" }), { target: { value: "type=Sensor" } });
        expect(context.setDraft).toHaveBeenCalledWith({ ...context.draft, text: "type=Sensor" });
    });

    it("resets on New query and renders its children", () => {
        const context = fakeQueryBuilderContext();
        renderPart(
            <Conditions>
                <Actions />
            </Conditions>,
            QueryBuilderProvider,
            context,
        );
        fireEvent.click(button("New query"));
        expect(context.reset).toHaveBeenCalledTimes(1);
        expect(button("Run")).toBeTruthy();
    });
});

describe("QueryBuilder.Preview and Error", () => {
    it("Preview shows the query only in builder mode", () => {
        const { unmount } = renderPart(<Preview />, QueryBuilderProvider, fakeQueryBuilderContext());
        expect(screen.getByText("type=Camera&q=temperature>25")).toBeTruthy();
        unmount();
        renderPart(<Preview />, QueryBuilderProvider, fakeQueryBuilderContext({ draft: queryDraft({ mode: "text" }) }));
        expect(screen.queryByText("type=Camera&q=temperature>25")).toBeNull();
    });

    it("Error shows only when there is one", () => {
        const { unmount } = renderPart(<Error />, QueryBuilderProvider, fakeQueryBuilderContext());
        expect(screen.queryByRole("alert")).toBeNull();
        unmount();
        renderPart(<Error />, QueryBuilderProvider, fakeQueryBuilderContext({ error: "Broker down" }));
        expect(screen.getByRole("alert").textContent).toBe("Broker down");
    });
});

describe("QueryBuilder.Actions", () => {
    it("runs, and disables while busy", () => {
        const context = fakeQueryBuilderContext();
        const { unmount } = renderPart(<Actions />, QueryBuilderProvider, context);
        fireEvent.click(button("Run"));
        expect(context.run).toHaveBeenCalledTimes(1);
        unmount();
        renderPart(<Actions />, QueryBuilderProvider, fakeQueryBuilderContext({ busy: true }));
        expect(button("Run").disabled).toBe(true);
    });

    it("shows Save only with saved queries", () => {
        renderPart(<Actions />, QueryBuilderProvider, fakeQueryBuilderContext());
        expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    });

    it("saves under a new name", async () => {
        const saved = fakeSavedQueries();
        renderPart(<Actions />, QueryBuilderProvider, fakeQueryBuilderContext({ saved }));
        fireEvent.click(button("Save"));
        const name = await screen.findByRole("textbox", { name: "Query name" });
        fireEvent.change(name, { target: { value: " Warm " } });
        fireEvent.keyDown(name, { key: "Enter" });
        expect(saved.save).toHaveBeenCalledWith("Warm");
    });

    it("updates the loaded saved query", () => {
        const saved = fakeSavedQueries({ loadedId: "q1" });
        renderPart(<Actions />, QueryBuilderProvider, fakeQueryBuilderContext({ saved }));
        fireEvent.click(button("Save"));
        expect(saved.update).toHaveBeenCalledTimes(1);
        expect(saved.save).not.toHaveBeenCalled();
    });

    it("hides Run without run, and renders nothing without run or saved queries", () => {
        const { container, unmount } = renderPart(
            <Actions />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({ run: undefined }),
        );
        expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
        expect(container.querySelector(".mantine-Group-root")).toBeNull();
        unmount();
        renderPart(
            <Actions />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({ run: undefined, saved: fakeSavedQueries() }),
        );
        expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
        expect(button("Save")).toBeTruthy();
    });
});

describe("QueryBuilder.GeoRegion", () => {
    it("picks a preset", async () => {
        const context = fakeQueryBuilderContext();
        renderPart(<GeoRegion />, QueryBuilderProvider, context);
        expect(screen.getByText("No region set")).toBeTruthy();
        fireEvent.click(button("Edit"));
        fireEvent.click(await screen.findByRole("button", { name: /^Delft/ }));
        expect(context.setDraft).toHaveBeenCalledWith({ ...context.draft, geo: context.presets[0] });
    });

    it("shows the region and clears it when disabled", () => {
        const context = fakeQueryBuilderContext({
            draft: queryDraft({ geo: { label: "Delft", lat: 52.01, lon: 4.36, radiusKm: 2 } }),
        });
        renderPart(<GeoRegion />, QueryBuilderProvider, context);
        expect(screen.getByText("Delft · 2 km")).toBeTruthy();
        fireEvent.click(screen.getByRole("checkbox", { name: "Enabled" }));
        expect(context.setDraft).toHaveBeenCalledWith({ ...context.draft, geo: null });
    });
});

describe("QueryBuilder.SavedQueries", () => {
    it("renders nothing without saved queries", () => {
        renderPart(<SavedQueries />, QueryBuilderProvider, fakeQueryBuilderContext());
        expect(screen.queryByText("Saved queries")).toBeNull();
    });

    it("loads, runs and deletes a saved query", () => {
        const saved = fakeSavedQueries({ loadedId: "q2" });
        renderPart(<SavedQueries />, QueryBuilderProvider, fakeQueryBuilderContext({ saved }));
        expect(screen.getByText("Dry sensors").closest('[role="button"]')?.getAttribute("aria-current")).toBe("true");
        fireEvent.click(screen.getByText("Hot cameras"));
        expect(saved.load).toHaveBeenCalledWith("q1");
        fireEvent.click(button("Run Hot cameras"));
        expect(saved.runSaved).toHaveBeenCalledWith("q1");
        fireEvent.click(button("Delete Dry sensors"));
        expect(saved.remove).toHaveBeenCalledWith("q2");
        expect(saved.load).toHaveBeenCalledTimes(1);
    });

    it("hides row actions the Root does not support", () => {
        const saved = fakeSavedQueries({ runSaved: undefined, remove: undefined });
        renderPart(<SavedQueries />, QueryBuilderProvider, fakeQueryBuilderContext({ saved }));
        expect(screen.queryByRole("button", { name: "Run Hot cameras" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Delete Hot cameras" })).toBeNull();
    });

    it("shows the empty text", () => {
        renderPart(
            <SavedQueries />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({ saved: fakeSavedQueries({ items: [] }) }),
        );
        expect(screen.getByText("No saved queries.")).toBeTruthy();
    });
});

describe("QueryBuilder.EntityIds", () => {
    it("writes typed ids into the draft", () => {
        const context = fakeQueryBuilderContext();
        renderPart(<EntityIds />, QueryBuilderProvider, context);
        fireEvent.change(screen.getByRole("textbox", { name: "Entity ids" }), { target: { value: "urn:a, urn:b" } });
        expect(context.setDraft).toHaveBeenCalledWith({
            ...context.draft,
            entityIds: { mode: "ids", value: "urn:a, urn:b" },
        });
    });

    it("switches to a pattern and keeps the text", () => {
        const context = fakeQueryBuilderContext({ draft: queryDraft({ entityIds: { mode: "ids", value: "urn:.*" } }) });
        renderPart(<EntityIds />, QueryBuilderProvider, context);
        fireEvent.click(screen.getByRole("radio", { name: "Pattern" }));
        expect(context.setDraft).toHaveBeenCalledWith({
            ...context.draft,
            entityIds: { mode: "pattern", value: "urn:.*" },
        });
    });

    it("labels the input after the mode", () => {
        renderPart(
            <EntityIds />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({ draft: queryDraft({ entityIds: { mode: "pattern", value: "x" } }) }),
        );
        expect((screen.getByRole("textbox", { name: "Entity id pattern" }) as HTMLInputElement).value).toBe("x");
    });

    it("is disabled with the lock reason", () => {
        renderPart(
            <EntityIds />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({ locked: { entityIds: "Can't edit ids here." } }),
        );
        expect(screen.getByText("Can't edit ids here.")).toBeTruthy();
    });
});

describe("QueryBuilder.Attributes", () => {
    it("shows the selected mode and names", () => {
        renderPart(
            <Attributes />,
            QueryBuilderProvider,
            fakeQueryBuilderContext({ draft: queryDraft({ attributes: { mode: "omit", names: ["status"] } }) }),
        );
        expect((screen.getByRole("radio", { name: "Hide" }) as HTMLInputElement).checked).toBe(true);
        expect(screen.getByText("status")).toBeTruthy();
    });

    it("offers the selected types' attributes and adds the chosen one", () => {
        const context = fakeQueryBuilderContext();
        renderPart(<Attributes />, QueryBuilderProvider, context);
        fireEvent.click(screen.getByLabelText("Attributes to show", { selector: "input" }));
        expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["status", "temperature"]);
        fireEvent.click(screen.getByRole("option", { name: "temperature" }));
        expect(context.setDraft).toHaveBeenCalledWith({
            ...context.draft,
            attributes: { mode: "pick", names: ["temperature"] },
        });
    });

    it("switches between show only and hide, keeping the names", () => {
        const context = fakeQueryBuilderContext({
            draft: queryDraft({ attributes: { mode: "pick", names: ["status"] } }),
        });
        renderPart(<Attributes />, QueryBuilderProvider, context);
        fireEvent.click(screen.getByRole("radio", { name: "Hide" }));
        expect(context.setDraft).toHaveBeenCalledWith({
            ...context.draft,
            attributes: { mode: "omit", names: ["status"] },
        });
    });
});

describe("QueryBuilder parts outside a Root", () => {
    it("throw a clear error", () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        expect(() => render(<Conditions />)).toThrow(
            "<QueryBuilder.Conditions> must be used inside a QueryBuilder Root.",
        );
        spy.mockRestore();
    });
});
