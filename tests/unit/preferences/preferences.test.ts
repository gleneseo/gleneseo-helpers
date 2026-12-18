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

/** The JSON Schema generated from the Preferences schema */
const { schema } = Schema.toJsonSchemaDocument(Preferences, {
  onExcessProperty: "error",
});

/** The trimmed-string pattern every string carries */
const trimmed = { pattern: "^\\S+(\\s\\S+)*$" };

/** A string of one kind: trimmed, matching the kind's pattern, and at most `maxLength` long */
const kind = (pattern: string, maxLength: number) => ({
  ...trimmed,
  allOf: [{ pattern }],
  maxLength,
});

const companyName = kind("^[A-Za-z0-9][A-Za-z0-9 &+,.'()-]*$", 80);

describe("Preferences", () => {
  it("should keep every pattern, maximum length, bound and minimum list length in its JSON Schema", () => {
    expect(schema).toMatchObject({
      additionalProperties: false,
      required: [
        "resume",
        "profile",
        "matchPercentages",
        "matchLimits",
        "senders",
        "minimumSalary",
        "blacklist",
        "aliases",
        "ignoredTitles",
        "blacklistReasons",
        "ignoredTitleReasons",
        "automaticLow",
        "inStateTooFar",
      ],
      properties: {
        resume: kind("\\.json$", 255),
        outputHome: kind("^(\\/|~(\\/|$))", 255),
        processedLabel: { ...trimmed, maxLength: 225 },
        profile: {
          additionalProperties: false,
          properties: {
            personalFacts: { items: { ...trimmed, maxLength: 200 } },
          },
        },
        matchPercentages: {
          additionalProperties: false,
          properties: {
            medium: { type: "integer", minimum: 1, maximum: 100 },
            high: { type: "integer", minimum: 1, maximum: 100 },
          },
        },
        matchLimits: {
          additionalProperties: false,
          properties: {
            medium: { type: "integer", minimum: 0, maximum: 10 },
            high: { type: "integer", minimum: 0, maximum: 10 },
          },
        },
        senders: {
          minItems: 1,
          items: kind(
            "^([a-z0-9._+-]+@)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}$",
            100,
          ),
        },
        minimumSalary: {
          additionalProperties: false,
          properties: {
            hourly: { type: "integer", minimum: 50 },
            yearly: { type: "integer", minimum: 104000 },
          },
        },
        blacklist: { items: companyName },
        aliases: {
          items: {
            additionalProperties: false,
            properties: {
              name: companyName,
              aliases: { minItems: 1, items: companyName },
            },
          },
        },
        ignoredTitles: { items: kind("^[A-Za-z0-9.][A-Za-z0-9 +#.-]*$", 60) },
        blacklistReasons: { items: { ...trimmed, maxLength: 30 } },
        ignoredTitleReasons: { items: { ...trimmed, maxLength: 30 } },
        automaticLow: { items: kind("^[A-Za-z0-9.][A-Za-z0-9 +#./-]*$", 40) },
        inStateTooFar: { items: kind("^[A-Za-z][A-Za-z .'-]*$", 30) },
      },
    });
  });

  it("should describe every property and array item in its JSON Schema", () => {
    expect(findUndescribed(schema as JsonSchema, "#")).toStrictEqual([]);
  });
});
