import {
    Actions,
    Attributes,
    Conditions,
    EntityIds,
    EntityTypes,
    Error,
    GeoRegion,
    Preview,
    SavedQueries,
} from "./parts";

export const QueryBuilder = {
    EntityTypes,
    EntityIds,
    Conditions,
    Attributes,
    Preview,
    Actions,
    Error,
    GeoRegion,
    SavedQueries,
};

export type QueryBuilderParts = typeof QueryBuilder;

export { QueryBuilderProvider, useQueryBuilderContext } from "./QueryBuilder.context";
export type {
    QueryBuilderContextValue,
    QueryBuilderLocks,
    QueryBuilderSavedContextValue,
} from "./QueryBuilder.context";
export type { QueryBuilderConditionsProps, QueryBuilderPartProps } from "./parts";
export {
    newQueryCondition,
    DEFAULT_OPERATORS as DEFAULT_QUERY_OPERATORS,
    EXISTS_OPERATOR as QUERY_EXISTS_OPERATOR,
} from "./queryBuilder.utils";
export type {
    QueryBuilderType,
    QueryBuilderCondition,
    QueryBuilderGeo,
    QueryBuilderDraft,
    QueryBuilderEntityIds,
    QueryBuilderAttributes,
    QueryBuilderSavedItem,
    QueryBuilderOperator,
} from "./QueryBuilder.types";
