import { useState, type FormEvent, type ReactNode } from "react";
import { Autocomplete, Button, Group, Stack, TextInput, type ComboboxItem, type OptionsFilter } from "@mantine/core";
import { useBrokerConfigContext, useBrokerConfigEditing, type BrokerConfigValues } from "../BrokerConfig.context";
import type { PartProps } from "./types";

export type BrokerConfigFormProps = PartProps & {
    submitLabel?: ReactNode;
    cancelLabel?: ReactNode;
};

const suggestionFilter: OptionsFilter = ({ options, search }) => {
    const q = search.trim().toLowerCase();
    const items = options as ComboboxItem[];
    if (!q || items.some((o) => o.value.toLowerCase() === q)) return options;
    return items.filter((o) => o.value.toLowerCase().includes(q));
};

const trimmed = (values: BrokerConfigValues): BrokerConfigValues =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.trim()]));

export function Form(props: BrokerConfigFormProps) {
    const { editing } = useBrokerConfigEditing("Form");
    if (!editing) return null;
    return <FormBody key={editing.id ?? ""} id={editing.id} {...props} />;
}

function FormBody({
    id,
    submitLabel = "Save",
    cancelLabel = "Cancel",
    className,
    style,
}: BrokerConfigFormProps & { id: string | null }) {
    const { fields, valuesOf, suggestionsOf, validate, save } = useBrokerConfigContext("Form");
    const { close } = useBrokerConfigEditing("Form");
    const [values, setValues] = useState(() => valuesOf(id));

    const clean = trimmed(values);
    const errors = validate?.(clean, id) ?? {};
    const missing = fields.some((field) => field.required && !clean[field.key]);
    const invalid = missing || Object.values(errors).some(Boolean);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (invalid) return;
        save(clean, id);
        close();
    };

    return (
        <form onSubmit={submit} className={className} style={style}>
            <Stack gap={10}>
                {fields.map((field) => {
                    const suggestions = suggestionsOf?.(field.key, id);
                    const common = {
                        label: field.label,
                        size: "sm",
                        placeholder: field.placeholder,
                        value: values[field.key] ?? "",
                        error: errors[field.key],
                    } as const;
                    const set = (value: string) => setValues((current) => ({ ...current, [field.key]: value }));
                    return suggestions?.length ? (
                        <Autocomplete
                            key={field.key}
                            {...common}
                            data={[...suggestions]}
                            filter={suggestionFilter}
                            onChange={set}
                        />
                    ) : (
                        <TextInput key={field.key} {...common} onChange={(event) => set(event.currentTarget.value)} />
                    );
                })}
                <Group justify="flex-end" gap="xs">
                    <Button size="sm" variant="default" onClick={close}>
                        {cancelLabel}
                    </Button>
                    <Button size="sm" type="submit" disabled={invalid}>
                        {submitLabel}
                    </Button>
                </Group>
            </Stack>
        </form>
    );
}
