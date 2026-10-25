import { describe, expect, it } from "vitest";
import { parseAccountListQuery } from "@/lib/accounts/list-query";
import { deniedEmployeePermissions, deniedManagerPermissions, type Actor } from "@/lib/authz/types";
import { canonicalProfileUrl, csvCell, sanitizeSearch } from "@/lib/domain/validation";
import { generateTotp } from "@/lib/vault/totp";

const employee: Actor = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "employee@example.com",
  fullName: "Employee",
  role: "employee",
  isActive: true,
  manager: null,
  employee: { ...deniedEmployeePermissions },
};

describe("validation and list queries", () => {
  it("builds the public profile address without contacting Instagram", () => {
    expect(canonicalProfileUrl("studio.north")).toBe("https://www.instagram.com/studio.north");
  });

  it("strips filter syntax out of search text", () => {
    expect(sanitizeSearch("IO-1,username).eq(")).toBe("IO-1username.eq");
  });

  it("neutralizes spreadsheet formulas in exports", () => {
    expect(csvCell("=cmd|'/c calc'!A0")).toBe("'=cmd|'/c calc'!A0");
    expect(csvCell('he said "hi"')).toBe('"he said ""hi"""');
  });

  it("forces employees onto their own active assignments", () => {
    const query = parseAccountListQuery(
      {
        assignment: "unassigned",
        archived: "1",
        employee: "22222222-2222-4222-8222-222222222222",
        q: "admin' or 1=1",
        sort: "password",
      },
      employee,
    );
    expect(query.assignment).toBe("mine");
    expect(query.includeArchived).toBe(false);
    expect(query.employeeId).toBeUndefined();
    expect(query.sort).toBe("updated_at");
    expect(query.q).toBe("admin or 11");
  });

  it("drops a manager filter for an employee outside the selected scope", () => {
    const manager: Actor = {
      id: "33333333-3333-4333-8333-333333333333",
      email: "manager@example.com",
      fullName: "Manager",
      role: "manager",
      isActive: true,
      employee: null,
      manager: {
        ...deniedManagerPermissions,
        canViewAccounts: true,
        canViewEmployees: true,
        scopeMode: "selected_employees",
        employeeIds: ["44444444-4444-4444-8444-444444444444"],
      },
    };
    const query = parseAccountListQuery(
      { employee: "55555555-5555-4555-8555-555555555555", assignment: "unassigned" },
      manager,
    );
    expect(query.employeeId).toBeUndefined();
    expect(query.assignment).toBe("all");
  });
});

describe("totp", () => {
  it("generates the RFC 6238 SHA1 code for the published test secret", () => {
    const result = generateTotp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59_000);
    expect(result.code).toBe("287082");
    expect(result.expiresIn).toBeGreaterThan(0);
    expect(result.expiresIn).toBeLessThanOrEqual(30);
  });
});
