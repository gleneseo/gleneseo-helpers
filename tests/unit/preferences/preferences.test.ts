import { describe, expect, it } from "vitest";
import { Schema } from "effect";

import Preferences from "../../../src/preferences/preferences.js";

interface JsonSchema {
  readonly description?: string;
  readonly properties?: Record<string, JsonSchema>;
  readonly items?: JsonSchema;
}

/**
 * Lists the location of every property and array item that has no description
 *
 * @param schema - The JSON Schema to walk
 * @param location - The location of `schema` in the document
 * @returns The locations without a description
 */
const findUndescribed = (schema: JsonSchema, location: string): string[] => [
  ...(schema.description === undefined || schema.description === ""
    ? [location]
    : []),
  ...Object.entries(schema.properties ?? {}).flatMap(([key, property]) =>
    findUndescribed(property, `${location}/${key}`),
  ),
  ...(schema.items === undefined
    ? []
    : findUndescribed(schema.items, `${location}/[]`)),
];

describe("Preferences", () => {
  it("should describe every property and array item in its JSON Schema", () => {
    const { schema } = Schema.toJsonSchemaDocument(Preferences);

    expect(findUndescribed(schema as JsonSchema, "#")).toStrictEqual([]);
  });
});
