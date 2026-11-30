import { Badge, Group } from "@mantine/core";
import { useSubscriptionListItem } from "../SubscriptionList.context";
import type { PartProps } from "./types";

export function Types({ className, style }: PartProps) {
    const subscription = useSubscriptionListItem("Types");
    return (
        <Group gap={4} className={className} style={style}>
            {subscription.types.map((type) => (
                <Badge key={type} variant="light" size="sm" radius="sm" tt="none">
                    {type}
                </Badge>
            ))}
            {subscription.ids?.length ? (
                <Badge variant="outline" size="sm" radius="sm" tt="none" title={subscription.ids.join("\n")}>
                    {subscription.ids.length === 1 ? subscription.ids[0] : `${subscription.ids.length} ids`}
                </Badge>
            ) : null}
            {subscription.idPattern && (
                <Badge variant="outline" size="sm" radius="sm" tt="none" title="Id pattern">
                    {`id ~ ${subscription.idPattern}`}
                </Badge>
            )}
            {subscription.idSelectors && (
                <Badge
                    variant="outline"
                    color="gray"
                    size="sm"
                    radius="sm"
                    tt="none"
                    title="Also selects entities by id or id pattern; not editable here."
                >
                    + id selectors
                </Badge>
            )}
        </Group>
    );
}
