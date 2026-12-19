import { assert, describe, it } from "@effect/vitest";
import { Option } from "effect";
import chooseOption, {
  type LocationOption,
} from "../../../src/job-posting-emails/choose-option.js";

/**
 * Builds an option
 *
 * @param location - The option's location, or none
 * @param workplace - The option's workplace label, or none
 * @returns The option
 */
const option = (location?: string, workplace?: string): LocationOption => ({
  location: Option.fromNullishOr(location),
  workplace: Option.fromNullishOr(workplace),
});

const officeInAustin = option("Austin, TX", "On-site");
const officeInLosAngeles = option("Los Angeles, CA", "On-site");
const hybridInAustin = option("Austin, TX", "Hybrid");
const hybridInLosAngeles = option("Los Angeles, CA", "Hybrid");
const remote = option("United States", "Remote");

describe("chooseOption", () => {
  it.each([
    {
      name: "a remote option over a hybrid one in Los Angeles",
      options: [hybridInLosAngeles, remote],
      chosen: remote,
    },
    {
      name: "an option whose location says remote, without a label",
      options: [officeInLosAngeles, option("Remote in the US")],
      chosen: option("Remote in the US"),
    },
    {
      name: "a hybrid option in Los Angeles over an in-office one there",
      options: [officeInLosAngeles, hybridInLosAngeles],
      chosen: hybridInLosAngeles,
    },
    {
      name: "an in-office option in Los Angeles over the first one listed",
      options: [hybridInAustin, officeInLosAngeles],
      chosen: officeInLosAngeles,
    },
    {
      name: "the first option listed when none is remote or in Los Angeles",
      options: [hybridInAustin, officeInAustin],
      chosen: hybridInAustin,
    },
    {
      name: "the first option listed in Los Angeles when it has no label",
      options: [option("Austin, TX"), option("Los Angeles, CA")],
      chosen: option("Austin, TX"),
    },
    {
      name: "the first of two equally preferred options",
      options: [remote, option("Canada", "Remote")],
      chosen: remote,
    },
    {
      name: "the only option, even without a location",
      options: [option()],
      chosen: option(),
    },
  ] as const)("should choose $name", ({ options, chosen }) => {
    assert.deepStrictEqual(chooseOption(options), chosen);
  });

  it.each(["los angeles, CA", "Downtown Los Angeles", "LOS ANGELES"])(
    "should take %s as in Los Angeles, ignoring case",
    (location) => {
      const hybrid = option(location, "Hybrid");

      assert.deepStrictEqual(
        chooseOption([officeInLosAngeles, hybrid]),
        hybrid,
      );
    },
  );

  it.each(["East Los Angeles2", "XLos Angeles", "Los Angelesé"])(
    "should not take %s as in Los Angeles, where the name is part of a longer word",
    (location) => {
      const hybrid = option(location, "Hybrid");

      assert.deepStrictEqual(
        chooseOption([hybridInAustin, hybrid]),
        hybridInAustin,
      );
    },
  );
});
