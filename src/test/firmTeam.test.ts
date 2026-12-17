import { describe, it, expect } from "vitest";
import { effectivePosition, inviteRoleFor, managesTeam, rosterNotAdded, validEmail } from "@/lib/firmTeam";
import { positionAccess } from "@/lib/firmModules";

describe("firm team", () => {
  it("owners and operations manage the team; salesmen don't", () => {
    expect(managesTeam("Owner / principal")).toBe(true);
    expect(managesTeam("Agency owner / principal")).toBe(true);
    expect(managesTeam("Operations / admin")).toBe(true);
    expect(managesTeam("Sales rep (licensed)")).toBe(false);
    expect(managesTeam(null)).toBe(false);
  });

  it("invites owners as client_owner, everyone else as client_team", () => {
    expect(inviteRoleFor("Owner / principal")).toBe("client_owner");
    expect(inviteRoleFor("Chief compliance officer (CCO)")).toBe("client_team");
  });

  it("lists Activation Meeting (4) people not added yet, once each", () => {
    const roster = [{ name: "A", email: "a@x.com" }, { name: "B", email: "B@x.com" }, { name: "B2", email: "b@x.com" }, { name: "No email" }];
    expect(rosterNotAdded(roster, [{ email: "A@X.com", status: "invited" }]).map((p) => p.name)).toEqual(["B"]);
    expect(rosterNotAdded(roster, [{ email: "a@x.com", status: "removed" }]).map((p) => p.name)).toEqual(["A", "B"]);
  });

  it("decides whose access limits the app", () => {
    expect(effectivePosition({ isAdmin: true, preview: null, myPosition: null, isOwnerRole: false })).toBeNull();
    expect(effectivePosition({ isAdmin: true, preview: "Marketing", myPosition: null, isOwnerRole: false })).toBe("Marketing");
    expect(effectivePosition({ isAdmin: false, preview: "Owner / principal", myPosition: "Marketing", isOwnerRole: false })).toBe("Marketing");
    expect(effectivePosition({ isAdmin: false, preview: null, myPosition: null, isOwnerRole: true })).toBeNull();
    const none = effectivePosition({ isAdmin: false, preview: null, myPosition: null, isOwnerRole: false })!;
    expect(positionAccess(none).access).toEqual(["insights"]);
  });

  it("checks emails", () => {
    expect(validEmail("sam@firm.com")).toBe(true);
    expect(validEmail("sam@firm")).toBe(false);
  });
});
